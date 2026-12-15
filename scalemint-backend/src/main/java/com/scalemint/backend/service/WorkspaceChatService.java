package com.scalemint.backend.service;

import com.scalemint.backend.dto.CollectionPage;
import com.scalemint.backend.dto.ChatConversationResponse;
import com.scalemint.backend.dto.PrivateChatMessageResponse;
import com.scalemint.backend.entity.PrivateChatAttachment;
import com.scalemint.backend.entity.PrivateChatMessage;
import com.scalemint.backend.entity.ChatReadState;
import com.scalemint.backend.dto.CreateWorkspaceChatMessageRequest;
import com.scalemint.backend.dto.WorkspaceChatMessageResponse;
import com.scalemint.backend.dto.WorkspaceChatParticipantResponse;
import com.scalemint.backend.entity.WorkspaceChatAttachment;
import com.scalemint.backend.entity.BusinessWorkspace;
import com.scalemint.backend.entity.User;
import com.scalemint.backend.entity.WorkspaceAssignment;
import com.scalemint.backend.entity.WorkspaceChatMessage;
import com.scalemint.backend.repository.BusinessWorkspaceRepository;
import com.scalemint.backend.repository.UserRepository;
import com.scalemint.backend.repository.WorkspaceAssignmentRepository;
import com.scalemint.backend.repository.WorkspaceChatAttachmentRepository;
import com.scalemint.backend.repository.WorkspaceChatMessageRepository;
import com.scalemint.backend.repository.PrivateChatAttachmentRepository;
import com.scalemint.backend.repository.PrivateChatMessageRepository;
import com.scalemint.backend.repository.ChatReadStateRepository;
import com.scalemint.backend.security.UserPrincipal;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.Instant;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class WorkspaceChatService {

    private final WorkspaceChatMessageRepository messageRepository;
    private final PrivateChatMessageRepository privateMessageRepository;
    private final PrivateChatAttachmentRepository privateAttachmentRepository;
    private final ChatReadStateRepository chatReadStateRepository;
    private final WorkspaceChatAttachmentRepository attachmentRepository;
    private final BusinessWorkspaceRepository workspaceRepository;
    private final WorkspaceAssignmentRepository assignmentRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;

    @Value("${app.upload-dir}")
    private String uploadDir;

    private static final int MAX_IMAGE_COUNT = 4;
    private static final long MAX_IMAGE_SIZE = 3L * 1024 * 1024;

    @Transactional(readOnly = true)
    public List<WorkspaceChatParticipantResponse> members(UUID workspaceId) {
        BusinessWorkspace workspace = requireWorkspace(workspaceId);
        assertCanAccess(workspace);
        return currentMembers(workspace).values().stream()
                .map(WorkspaceChatParticipantResponse::new)
                .toList();
    }

    @Transactional
    public List<ChatConversationResponse> inbox() {
        UserPrincipal principal = currentPrincipal();
        List<BusinessWorkspace> workspaces;
        if (principal.getRole() == User.Role.ADMIN) {
            workspaces = workspaceRepository.findAll();
        } else if (principal.getRole() == User.Role.CLIENT) {
            workspaces = workspaceRepository.findById(principal.getWorkspaceId()).stream().toList();
        } else {
            Map<UUID, BusinessWorkspace> assigned = new LinkedHashMap<>();
            assignmentRepository.findByEmployeeId(principal.getId()).forEach(a -> assigned.put(a.getWorkspace().getId(), a.getWorkspace()));
            workspaceRepository.findBySalesCloserId(principal.getId()).forEach(w -> assigned.put(w.getId(), w));
            workspaces = new ArrayList<>(assigned.values());
        }
        List<ChatConversationResponse> conversations = new ArrayList<>();
        Pageable latest = PageRequest.of(0, 1);
        for (BusinessWorkspace workspace : workspaces) {
            assertCanAccess(workspace);
            List<WorkspaceChatMessage> lastGroup = messageRepository.findLatestGroupMessage(workspace.getId(), latest);
            WorkspaceChatMessage groupMessage = lastGroup.isEmpty() ? null : lastGroup.get(0);
            String groupKey = groupConversationKey(workspace.getId());
            Instant groupBaseline = groupMessage == null ? Instant.now() : groupMessage.getCreatedAt();
            Instant groupReadAt = ensureReadState(principal.getId(), groupKey, groupBaseline).getReadAt();
            long groupUnread = messageRepository.countByWorkspaceIdAndDirectRecipientIdIsNullAndAuthorIdNotAndCreatedAtAfter(
                    workspace.getId(), principal.getId(), groupReadAt);
            conversations.add(conversation("group:" + workspace.getId(), "GROUP", workspace.getBusinessName(),
                    "Client and assigned ScaleMint team", workspace.getId(), null, groupMessage, groupUnread));

        }
        List<User> people = new ArrayList<>();
        if (principal.getRole() == User.Role.ADMIN) {
            people.addAll(userRepository.findByRole(User.Role.CLIENT));
            for (User.Role role : List.of(User.Role.SALES_CLOSER, User.Role.ACCOUNT_MANAGER, User.Role.MEDIA_BUYER,
                    User.Role.DEVELOPER, User.Role.DESIGNER)) people.addAll(userRepository.findByRole(role));
            people.addAll(userRepository.findByRole(User.Role.CUSTOM_EMPLOYEE));
        } else {
            people.addAll(userRepository.findByRole(User.Role.ADMIN));
        }
        for (User person : people) {
            if (!canPrivateChat(principal.getRole(), person.getRole())) continue;
            List<PrivateChatMessage> last = privateMessageRepository.findLatest(principal.getId(), person.getId(), latest);
            String directKey = personConversationKey(person.getId());
            Instant directBaseline = last.isEmpty() ? Instant.now() : last.get(0).getCreatedAt();
            Instant directReadAt = ensureReadState(principal.getId(), directKey, directBaseline).getReadAt();
            long directUnread = privateMessageRepository.countBySenderIdAndRecipientIdAndCreatedAtAfter(
                    person.getId(), principal.getId(), directReadAt);
            BusinessWorkspace peerWorkspace = person.getWorkspace();
            String subtitle = person.getRole() == User.Role.CLIENT && peerWorkspace != null
                    ? peerWorkspace.getBusinessName() + " · Client"
                    : person.getRole() == User.Role.ADMIN ? "ScaleMint admin" : displayRoleName(person);
            conversations.add(new ChatConversationResponse("person:" + person.getId(), "PERSON", displayName(person),
                    subtitle, peerWorkspace == null ? null : peerWorkspace.getId(), person.getId(),
                    last.isEmpty() ? "Start a conversation" : preview(last.get(0).getBody(), last.get(0).getAttachments().size()),
                    last.isEmpty() ? null : last.get(0).getCreatedAt(), directUnread));
        }
        conversations.sort((left, right) -> {
            if (left.lastMessageAt() == null) return right.lastMessageAt() == null ? left.title().compareToIgnoreCase(right.title()) : 1;
            if (right.lastMessageAt() == null) return -1;
            return right.lastMessageAt().compareTo(left.lastMessageAt());
        });
        return conversations;
    }

    @Transactional
    public void markGroupRead(UUID workspaceId) {
        BusinessWorkspace workspace = requireWorkspace(workspaceId);
        assertCanAccess(workspace);
        updateReadState(currentPrincipal().getId(), groupConversationKey(workspaceId), Instant.now());
    }

    @Transactional
    public void markPrivateRead(UUID participantId) {
        assertPrivateParticipant(participantId);
        updateReadState(currentPrincipal().getId(), personConversationKey(participantId), Instant.now());
    }

    @Transactional(readOnly = true)
    public CollectionPage<PrivateChatMessageResponse> privateMessages(UUID participantId, int page, int size, String query) {
        User peer = assertPrivateParticipant(participantId);
        UserPrincipal principal = currentPrincipal();
        if (page < 0 || size < 1 || size > 100) throw new IllegalArgumentException("Invalid page or size");
        String search = normalizeChatSearch(query);
        Pageable pageable = PageRequest.of(page, size, Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id")));
        Page<PrivateChatMessage> result = search.isEmpty()
                ? privateMessageRepository.findConversation(principal.getId(), peer.getId(), pageable)
                : privateMessageRepository.searchConversation(principal.getId(), peer.getId(), search, pageable);
        return new CollectionPage<>(result.getContent().stream().map(PrivateChatMessageResponse::new).toList(),
                page, size, result.getTotalElements(), result.getTotalPages());
    }

    @Transactional
    public PrivateChatMessageResponse sendPrivate(UUID participantId, CreateWorkspaceChatMessageRequest request,
            List<MultipartFile> images) {
        User peer = assertPrivateParticipant(participantId);
        UserPrincipal principal = currentPrincipal();
        User author = userRepository.findById(principal.getId())
                .orElseThrow(() -> new EntityNotFoundException("Current user not found"));
        String body = request.body() == null ? "" : request.body().trim();
        List<MultipartFile> uploads = images == null ? List.of() : images.stream().filter(file -> !file.isEmpty()).toList();
        if (body.isBlank() && uploads.isEmpty()) throw new IllegalArgumentException("Write a message or attach an image before sending");
        if (request.mentionedUserIds() != null && !request.mentionedUserIds().isEmpty()) throw new IllegalArgumentException("Mentions are available in group chats");
        if (uploads.size() > MAX_IMAGE_COUNT) throw new IllegalArgumentException("You can attach up to four images to one message");
        ensureReadState(peer.getId(), personConversationKey(author.getId()), Instant.now());
        PrivateChatMessage saved = privateMessageRepository.save(PrivateChatMessage.builder()
                .senderId(author.getId()).recipientId(peer.getId()).authorName(displayName(author)).body(body).build());
        List<Path> storedFiles = new ArrayList<>();
        try {
            for (MultipartFile upload : uploads) savePrivateImage(saved, upload, storedFiles);
            saved = privateMessageRepository.save(saved);
        } catch (RuntimeException exception) {
            storedFiles.forEach(path -> { try { Files.deleteIfExists(path); } catch (IOException ignored) { } });
            throw exception;
        }
        notificationService.notifyAll(List.of(peer), "New message from " + displayName(author), "/chat/direct/" + author.getId());
        return new PrivateChatMessageResponse(saved);
    }

    @Transactional(readOnly = true)
    public PrivateChatAttachment getPrivateAttachment(UUID attachmentId) {
        PrivateChatAttachment attachment = privateAttachmentRepository.findById(attachmentId)
                .orElseThrow(() -> new EntityNotFoundException("Chat image not found"));
        UUID viewer = currentPrincipal().getId();
        PrivateChatMessage message = attachment.getMessage();
        if (!viewer.equals(message.getSenderId()) && !viewer.equals(message.getRecipientId()))
            throw new EntityNotFoundException("Chat image not found");
        return attachment;
    }

    @Transactional(readOnly = true)
    public CollectionPage<WorkspaceChatMessageResponse> list(UUID workspaceId, int page, int size, String query) {
        BusinessWorkspace workspace = requireWorkspace(workspaceId);
        assertCanAccess(workspace);
        if (page < 0 || size < 1 || size > 100) {
            throw new IllegalArgumentException("Page must be non-negative and size must be between 1 and 100");
        }
        String search = normalizeChatSearch(query);
        Pageable pageable = PageRequest.of(page, size, Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id")));
        Page<WorkspaceChatMessage> result = search.isEmpty()
                ? messageRepository.findByWorkspaceIdAndDirectRecipientIdIsNull(workspaceId, pageable)
                : messageRepository.findByWorkspaceIdAndDirectRecipientIdIsNullAndBodyContainingIgnoreCase(workspaceId, search, pageable);
        List<WorkspaceChatMessageResponse> items = result.getContent().stream()
                .map(WorkspaceChatMessageResponse::new)
                .toList();
        return new CollectionPage<>(items, page, size, result.getTotalElements(), result.getTotalPages());
    }

    private String normalizeChatSearch(String query) {
        if (query == null) return "";
        String normalized = query.trim();
        if (normalized.length() > 200) throw new IllegalArgumentException("Search must be 200 characters or fewer");
        return normalized;
    }

    @Transactional
    public WorkspaceChatMessageResponse send(UUID workspaceId, CreateWorkspaceChatMessageRequest request, List<MultipartFile> images) {
        BusinessWorkspace workspace = requireWorkspace(workspaceId);
        assertCanAccess(workspace);
        UserPrincipal principal = currentPrincipal();
        User author = userRepository.findById(principal.getId())
                .orElseThrow(() -> new EntityNotFoundException("Current user not found"));

        Map<UUID, User> members = currentMembers(workspace);
        Set<UUID> mentionedIds = request.mentionedUserIds() == null ? Set.of() : Set.copyOf(request.mentionedUserIds());
        if (!members.keySet().containsAll(mentionedIds)) {
            throw new IllegalArgumentException("You can only mention people in this workspace chat");
        }

        String body = request.body() == null ? "" : request.body().trim();
        List<MultipartFile> uploads = images == null ? List.of() : images.stream().filter(file -> !file.isEmpty()).toList();
        if (body.isBlank() && uploads.isEmpty()) {
            throw new IllegalArgumentException("Write a message or attach an image before sending");
        }
        if (uploads.size() > MAX_IMAGE_COUNT) {
            throw new IllegalArgumentException("You can attach up to four images to one message");
        }

        WorkspaceChatMessage message = WorkspaceChatMessage.builder()
                .workspace(workspace)
                .authorId(author.getId())
                .authorName(displayName(author))
                .body(body)
                .mentionedUserIds(mentionedIds)
                .build();
        for (User member : members.values()) {
            if (!member.getId().equals(author.getId())) {
                ensureReadState(member.getId(), groupConversationKey(workspaceId), Instant.now());
            }
        }
        WorkspaceChatMessage saved = messageRepository.save(message);
        List<Path> storedFiles = new ArrayList<>();
        try {
            for (MultipartFile image : uploads) saveImage(saved, image, storedFiles);
            saved = messageRepository.save(saved);
        } catch (RuntimeException exception) {
            storedFiles.forEach(path -> {
                try { Files.deleteIfExists(path); } catch (IOException ignored) { }
            });
            throw exception;
        }

        String link = "/workspaces/" + workspaceId + "/chat";
        for (User recipient : members.values()) {
            if (recipient.getId().equals(author.getId())) continue;
            String text = mentionedIds.contains(recipient.getId())
                    ? "You were mentioned in the workspace chat"
                    : "New message in the workspace chat";
            notificationService.notifyAll(List.of(recipient), text, link);
        }

        return new WorkspaceChatMessageResponse(saved);
    }

    @Transactional(readOnly = true)
    public WorkspaceChatAttachment getAttachment(UUID workspaceId, UUID attachmentId) {
        BusinessWorkspace workspace = requireWorkspace(workspaceId);
        WorkspaceChatAttachment attachment = attachmentRepository.findById(attachmentId)
                .orElseThrow(() -> new EntityNotFoundException("Chat image not found"));
        if (!workspaceId.equals(attachment.getMessage().getWorkspace().getId())) {
            throw new EntityNotFoundException("Chat image not found");
        }
        WorkspaceChatMessage message = attachment.getMessage();
        if (message.getDirectRecipientId() == null) {
            assertCanAccess(workspace);
        } else {
            UUID viewer = currentPrincipal().getId();
            if (!viewer.equals(message.getAuthorId()) && !viewer.equals(message.getDirectRecipientId())) {
                throw new EntityNotFoundException("Chat image not found");
            }
        }
        return attachment;
    }

    private ChatConversationResponse conversation(String id, String type, String title, String subtitle,
            UUID workspaceId, UUID participantId, WorkspaceChatMessage lastMessage, long unreadCount) {
        String preview = lastMessage == null ? "Start a conversation" :
                (lastMessage.getBody() == null || lastMessage.getBody().isBlank() ? "Photo" : lastMessage.getBody());
        return new ChatConversationResponse(id, type, title, subtitle, workspaceId, participantId,
                preview, lastMessage == null ? null : lastMessage.getCreatedAt(), unreadCount);
    }

    private ChatReadState ensureReadState(UUID userId, String conversationKey, Instant baseline) {
        return chatReadStateRepository.findByUserIdAndConversationKey(userId, conversationKey)
                .orElseGet(() -> chatReadStateRepository.save(ChatReadState.builder()
                        .userId(userId).conversationKey(conversationKey).readAt(baseline).build()));
    }

    private void updateReadState(UUID userId, String conversationKey, Instant readAt) {
        ChatReadState state = ensureReadState(userId, conversationKey, readAt);
        if (state.getReadAt().isBefore(readAt)) {
            state.setReadAt(readAt);
            chatReadStateRepository.save(state);
        }
    }

    private String groupConversationKey(UUID workspaceId) {
        return "GROUP:" + workspaceId;
    }

    private String personConversationKey(UUID participantId) {
        return "PERSON:" + participantId;
    }

    private void savePrivateImage(PrivateChatMessage message, MultipartFile upload, List<Path> storedFiles) {
        if (upload.getSize() > MAX_IMAGE_SIZE) throw new IllegalArgumentException("Each image must be 3 MB or smaller");
        try {
            byte[] bytes = upload.getBytes();
            String mediaType = identifyImageType(bytes);
            String extension = switch (mediaType) {
                case "image/jpeg" -> ".jpg";
                case "image/png" -> ".png";
                case "image/webp" -> ".webp";
                default -> throw new IllegalArgumentException("Only JPG, PNG, and WebP images are supported");
            };
            String originalName = safeOriginalName(upload.getOriginalFilename(), extension);
            String first = message.getSenderId().toString().compareTo(message.getRecipientId().toString()) < 0
                    ? message.getSenderId().toString() : message.getRecipientId().toString();
            String second = first.equals(message.getSenderId().toString()) ? message.getRecipientId().toString() : message.getSenderId().toString();
            Path directory = Paths.get(uploadDir, "private-chat", first + "_" + second);
            Files.createDirectories(directory);
            Path filePath = directory.resolve(UUID.randomUUID() + extension);
            Files.write(filePath, bytes);
            storedFiles.add(filePath);
            message.getAttachments().add(PrivateChatAttachment.builder().message(message).originalFileName(originalName)
                    .mediaType(mediaType).sizeBytes(bytes.length).filePath(filePath.toString()).build());
        } catch (IOException exception) {
            throw new IllegalStateException("Could not save chat image", exception);
        }
    }

    private User assertPrivateParticipant(UUID participantId) {
        UserPrincipal principal = currentPrincipal();
        User peer = userRepository.findById(participantId)
                .orElseThrow(() -> new EntityNotFoundException("Chat participant not found"));
        if (!canPrivateChat(principal.getRole(), peer.getRole()))
            throw new AccessDeniedException("Private chat is limited to admin, employee, and client support conversations");
        return peer;
    }

    private boolean canPrivateChat(User.Role viewer, User.Role peer) {
        return (viewer == User.Role.ADMIN && (peer == User.Role.CLIENT || isEmployee(peer)))
                || (isEmployee(viewer) && peer == User.Role.ADMIN)
                || (viewer == User.Role.CLIENT && peer == User.Role.ADMIN);
    }

    private boolean isEmployee(User.Role role) {
        return Set.of(User.Role.SALES_CLOSER, User.Role.ACCOUNT_MANAGER, User.Role.MEDIA_BUYER,
                User.Role.DEVELOPER, User.Role.DESIGNER, User.Role.CUSTOM_EMPLOYEE).contains(role);
    }

    private String displayRoleName(User user) {
        return user.getEmployeeRoleDefinition() == null ? roleName(user.getRole()) : user.getEmployeeRoleDefinition().getName();
    }

    private String roleName(User.Role role) {
        String[] words = role.name().toLowerCase().split("_");
        for (int i = 0; i < words.length; i++) words[i] = Character.toUpperCase(words[i].charAt(0)) + words[i].substring(1);
        return String.join(" ", words);
    }

    private String preview(String body, int attachmentCount) {
        return body == null || body.isBlank() ? (attachmentCount > 1 ? "Photos" : "Photo") : body;
    }

    private void saveImage(WorkspaceChatMessage message, MultipartFile upload, List<Path> storedFiles) {
        if (upload.getSize() > MAX_IMAGE_SIZE) throw new IllegalArgumentException("Each image must be 3 MB or smaller");
        try {
            byte[] bytes = upload.getBytes();
            String mediaType = identifyImageType(bytes);
            String extension = switch (mediaType) {
                case "image/jpeg" -> ".jpg";
                case "image/png" -> ".png";
                case "image/webp" -> ".webp";
                default -> throw new IllegalArgumentException("Only JPG, PNG, and WebP images are supported");
            };
            String originalName = safeOriginalName(upload.getOriginalFilename(), extension);
            Path directory = Paths.get(uploadDir, message.getWorkspace().getId().toString(), "chat");
            Files.createDirectories(directory);
            Path filePath = directory.resolve(UUID.randomUUID() + extension);
            Files.write(filePath, bytes);
            storedFiles.add(filePath);
            message.getAttachments().add(WorkspaceChatAttachment.builder()
                    .message(message).originalFileName(originalName).mediaType(mediaType)
                    .sizeBytes(bytes.length).filePath(filePath.toString()).build());
        } catch (IOException exception) {
            throw new IllegalStateException("Could not save chat image", exception);
        }
    }

    private String identifyImageType(byte[] bytes) {
        if (bytes.length >= 8 && (bytes[0] & 0xff) == 0x89 && bytes[1] == 0x50 && bytes[2] == 0x4e && bytes[3] == 0x47
                && bytes[4] == 0x0d && bytes[5] == 0x0a && bytes[6] == 0x1a && bytes[7] == 0x0a) return "image/png";
        if (bytes.length >= 3 && (bytes[0] & 0xff) == 0xff && (bytes[1] & 0xff) == 0xd8 && (bytes[2] & 0xff) == 0xff) return "image/jpeg";
        if (bytes.length >= 12 && bytes[0] == 'R' && bytes[1] == 'I' && bytes[2] == 'F' && bytes[3] == 'F'
                && bytes[8] == 'W' && bytes[9] == 'E' && bytes[10] == 'B' && bytes[11] == 'P') return "image/webp";
        throw new IllegalArgumentException("The selected file is not a supported JPG, PNG, or WebP image");
    }

    private String safeOriginalName(String filename, String extension) {
        String value = filename == null ? "image" + extension : filename.replace('\\', '/');
        value = value.substring(value.lastIndexOf('/') + 1).replaceAll("[\\p{Cntrl}]", "").trim();
        if (value.isBlank()) value = "image" + extension;
        return value.length() > 255 ? value.substring(value.length() - 255) : value;
    }

    private BusinessWorkspace requireWorkspace(UUID workspaceId) {
        return workspaceRepository.findById(workspaceId)
                .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + workspaceId));
    }

    private Map<UUID, User> currentMembers(BusinessWorkspace workspace) {
        Map<UUID, User> members = new LinkedHashMap<>();
        userRepository.findByRole(User.Role.ADMIN).forEach(user -> members.put(user.getId(), user));
        userRepository.findByWorkspaceIdAndRole(workspace.getId(), User.Role.CLIENT)
                .ifPresent(user -> members.put(user.getId(), user));

        List<WorkspaceAssignment> assignments = assignmentRepository.findByWorkspaceId(workspace.getId());
        assignments.stream().map(WorkspaceAssignment::getEmployee)
                .forEach(user -> members.put(user.getId(), user));
        if (workspace.getSalesCloser() != null) {
            User closer = workspace.getSalesCloser();
            members.put(closer.getId(), closer);
        }
        return members;
    }

    private void assertCanAccess(BusinessWorkspace workspace) {
        UserPrincipal principal = currentPrincipal();
        if (principal.getRole() == User.Role.ADMIN) return;
        if (principal.getRole() == User.Role.CLIENT && workspace.getId().equals(principal.getWorkspaceId())) return;

        boolean assigned = assignmentRepository.findByEmployeeId(principal.getId()).stream()
                .anyMatch(assignment -> assignment.getWorkspace().getId().equals(workspace.getId()));
        boolean legacyCloser = principal.getRole() == User.Role.SALES_CLOSER
                && workspace.getSalesCloser() != null
                && workspace.getSalesCloser().getId().equals(principal.getId());
        if (!assigned && !legacyCloser) {
            throw new AccessDeniedException("Not authorized for this workspace chat");
        }
    }

    private String displayName(User user) {
        return user.getName() == null || user.getName().isBlank() ? user.getEmail() : user.getName();
    }

    private UserPrincipal currentPrincipal() {
        return (UserPrincipal) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
    }
}
