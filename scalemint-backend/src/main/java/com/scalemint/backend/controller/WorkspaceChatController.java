package com.scalemint.backend.controller;

import com.scalemint.backend.dto.CollectionPage;
import com.scalemint.backend.dto.CreateWorkspaceChatMessageRequest;
import com.scalemint.backend.dto.WorkspaceChatMessageResponse;
import com.scalemint.backend.dto.WorkspaceChatParticipantResponse;
import com.scalemint.backend.service.WorkspaceChatService;
import com.scalemint.backend.service.FileStorage;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.InputStreamResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/workspaces/{workspaceId}/chat")
@RequiredArgsConstructor
public class WorkspaceChatController {

    private final WorkspaceChatService chatService;
    private final FileStorage fileStorage;

    @GetMapping("/members")
    public List<WorkspaceChatParticipantResponse> members(@PathVariable UUID workspaceId) {
        return chatService.members(workspaceId);
    }

    @PostMapping("/read")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void markRead(@PathVariable UUID workspaceId) {
        chatService.markGroupRead(workspaceId);
    }

    @GetMapping("/messages")
    public CollectionPage<WorkspaceChatMessageResponse> messages(
            @PathVariable UUID workspaceId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size,
            @RequestParam(required = false) String q) {
        return chatService.list(workspaceId, page, size, q);
    }

    @PostMapping(value = "/messages", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public WorkspaceChatMessageResponse send(
            @PathVariable UUID workspaceId,
            @Valid @RequestPart("message") CreateWorkspaceChatMessageRequest request,
            @RequestPart(value = "images", required = false) List<MultipartFile> images) {
        return chatService.send(workspaceId, request, images);
    }

    @GetMapping("/attachments/{attachmentId}")
    public ResponseEntity<Resource> attachment(@PathVariable UUID workspaceId, @PathVariable UUID attachmentId) {
        var attachment = chatService.getAttachment(workspaceId, attachmentId);
        if (!fileStorage.exists(attachment.getFilePath())) return ResponseEntity.notFound().build();
        Resource resource;
        try {
            resource = new InputStreamResource(fileStorage.open(attachment.getFilePath()));
        } catch (IOException exception) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(attachment.getMediaType()))
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.inline().filename(attachment.getOriginalFileName()).build().toString())
                .header("X-Content-Type-Options", "nosniff")
                .body(resource);
    }
}
