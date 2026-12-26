package com.scalemint.backend.service;

import com.scalemint.backend.dto.ContractResponse;
import com.scalemint.backend.dto.SignaturePlacementRequest;
import com.scalemint.backend.entity.BusinessWorkspace;
import com.scalemint.backend.entity.ChecklistItem;
import com.scalemint.backend.entity.Contract;
import com.scalemint.backend.entity.Trial;
import com.scalemint.backend.entity.User;
import com.scalemint.backend.repository.BusinessWorkspaceRepository;
import com.scalemint.backend.repository.ChecklistItemRepository;
import com.scalemint.backend.repository.ContractRepository;
import com.scalemint.backend.repository.UserRepository;
import com.scalemint.backend.repository.TrialRepository;
import com.scalemint.backend.repository.WorkspaceAssignmentRepository;
import com.scalemint.backend.security.UserPrincipal;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardOpenOption;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class ContractService {

    private static final List<String> ALLOWED_EXTENSIONS = List.of(".pdf", ".doc", ".docx", ".png", ".jpg", ".jpeg");

    private final ContractRepository contractRepository;
    private final BusinessWorkspaceRepository workspaceRepository;
    private final ChecklistItemRepository checklistItemRepository;
    private final UserRepository userRepository;
    private final TrialRepository trialRepository;
    private final WorkspaceAssignmentRepository assignmentRepository;
    private final DocumentSigningService documentSigningService;
    private final WorkspaceLifecycleService lifecycleService;

    @Value("${app.upload-dir}")
    private String uploadDir;

    @Transactional
    public ContractResponse upload(UUID workspaceId, UUID checklistItemId, Contract.ContractType contractType, MultipartFile file) {
        BusinessWorkspace workspace = workspaceRepository.findById(workspaceId)
                .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + workspaceId));

        ChecklistItem checklistItem = null;
        Contract contract = null;
        if (checklistItemId != null) {
            checklistItem = checklistItemRepository.findById(checklistItemId)
                    .orElseThrow(() -> new EntityNotFoundException("Checklist item not found: " + checklistItemId));
            if (!workspaceId.equals(checklistItem.getWorkspace().getId())) {
                throw new IllegalArgumentException("Checklist item belongs to a different workspace");
            }
            contract = contractRepository.findByChecklistItemId(checklistItemId).orElse(null);
        }
        if (contract == null) {
            contract = new Contract();
        }
        boolean replacingSignedAgreement = contract.getStatus() == Contract.ContractStatus.SIGNED
                || contract.getStatus() == Contract.ContractStatus.COMPLETED;

        String originalFilename = file.getOriginalFilename();
        String extension = "";
        if (originalFilename != null && originalFilename.contains(".")) {
            extension = originalFilename.substring(originalFilename.lastIndexOf('.'));
        }
        if (!ALLOWED_EXTENSIONS.contains(extension.toLowerCase())) {
            throw new IllegalArgumentException("Agreement files must be PDF, Word, PNG, or JPEG (.pdf, .doc, .docx, .png, .jpg, .jpeg)");
        }
        String storedName = UUID.randomUUID() + extension;

        try {
            Path workspaceDir = Paths.get(uploadDir, workspaceId.toString());
            Files.createDirectories(workspaceDir);
            Path targetPath = workspaceDir.resolve(storedName);
            file.transferTo(targetPath);
            contract.setDocumentPath(targetPath.toString());
        } catch (IOException e) {
            throw new IllegalStateException("Failed to store contract document", e);
        }

        UserPrincipal principal = currentPrincipal();
        User uploader = userRepository.findById(principal.getId())
                .orElseThrow(() -> new EntityNotFoundException("User not found: " + principal.getId()));

        contract.setWorkspace(workspace);
        contract.setChecklistItem(checklistItem);
        contract.setContractType(contractType);
        contract.setOriginalFileName(originalFilename);
        contract.setUploadedBy(uploader);
        contract.setStatus(Contract.ContractStatus.SENT);
        contract.setSentAt(LocalDateTime.now());
        contract.setSignedAt(null);
        contract.setSignedByName(null);
        contract.setSignedIp(null);
        contract.setSignedDocumentPath(null);

        Contract saved = contractRepository.save(contract);
        if (replacingSignedAgreement && checklistItem != null) {
            checklistItem.setStatus(ChecklistItem.ItemStatus.PENDING);
            checklistItem.setCompletedAt(null);
            checklistItem.setCompletedBy(null);
            checklistItemRepository.save(checklistItem);

            BusinessWorkspace.LifecycleStage signedStage = contractType == Contract.ContractType.TRIAL_AGREEMENT
                    ? BusinessWorkspace.LifecycleStage.TRIAL_AGREEMENT_SIGNED
                    : BusinessWorkspace.LifecycleStage.CONTRACT_SIGNED;
            BusinessWorkspace.LifecycleStage awaitingSignatureStage = contractType == Contract.ContractType.TRIAL_AGREEMENT
                    ? BusinessWorkspace.LifecycleStage.CALL_COMPLETED
                    : BusinessWorkspace.LifecycleStage.CONTRACT_SENT;
            if (workspace.getLifecycleStage() == signedStage) {
                lifecycleService.changeStage(workspace, awaitingSignatureStage, contractType.name() + "_REPLACED");
            }
        }
        return new ContractResponse(saved);
    }

    public List<ContractResponse> listForWorkspace(UUID workspaceId) {
        assertCanAccessWorkspace(workspaceId);
        return contractRepository.findByWorkspaceId(workspaceId).stream()
                .map(ContractResponse::new)
                .collect(Collectors.toList());
    }

    public ContractResponse getForChecklistItem(UUID checklistItemId) {
        Contract contract = contractRepository.findByChecklistItemId(checklistItemId)
                .orElseThrow(() -> new EntityNotFoundException("No contract uploaded for this step"));
        assertCanAccessWorkspace(contract.getWorkspace().getId());
        return new ContractResponse(contract);
    }

    public Contract getContractForDownload(UUID contractId) {
        Contract contract = contractRepository.findById(contractId)
                .orElseThrow(() -> new EntityNotFoundException("Contract not found: " + contractId));
        assertCanAccessWorkspace(contract.getWorkspace().getId());
        Path documentPath;
        try {
            documentPath = Paths.get(resolveServedPath(contract)).toAbsolutePath().normalize();
        } catch (RuntimeException exception) {
            throw new EntityNotFoundException("The stored agreement file path is invalid. Restore the agreement from backup; do not upload it as a new agreement.");
        }
        if (!Files.isRegularFile(documentPath)) {
            throw new EntityNotFoundException("The stored agreement file is missing. Restore its signed copy from backup; do not upload it as a new agreement.");
        }
        return contract;
    }

    public InputStream openFileStream(Contract contract) {
        try {
            return Files.newInputStream(Paths.get(resolveServedPath(contract)));
        } catch (IOException e) {
            throw new IllegalStateException("Failed to read contract document", e);
        }
    }

    public String probeContentType(Contract contract) {
        try {
            String type = Files.probeContentType(Paths.get(resolveServedPath(contract)));
            return type != null ? type : "application/octet-stream";
        } catch (IOException e) {
            return "application/octet-stream";
        }
    }

    // Once a signature has been burned into a copy of the document, that's what everyone
    // should see when viewing/downloading - the original upload stays around untouched.
    private String resolveServedPath(Contract contract) {
        return contract.getSignedDocumentPath() != null ? contract.getSignedDocumentPath() : contract.getDocumentPath();
    }

    @Transactional
    public ContractResponse sign(UUID contractId, String signedByName, List<SignaturePlacementRequest> placements, String ipAddress) {
        Contract contract = contractRepository.findForSigning(contractId)
                .orElseThrow(() -> new EntityNotFoundException("Contract not found: " + contractId));

        UserPrincipal principal = currentPrincipal();
        if (principal.getRole() != User.Role.CLIENT || !contract.getWorkspace().getId().equals(principal.getWorkspaceId())) {
            throw new AccessDeniedException("Only the client on this workspace can sign this document");
        }

        if (contract.getStatus() == Contract.ContractStatus.SIGNED) {
            return new ContractResponse(contract);
        }
        if (contract.getContractType() == Contract.ContractType.PARTNERSHIP_AGREEMENT
                && trialRepository.findByWorkspaceId(contract.getWorkspace().getId())
                .map(Trial::getOutcome)
                .filter(outcome -> outcome == Trial.TrialOutcome.CONVERTED)
                .isEmpty()) {
            throw new IllegalArgumentException("The client must choose to continue after the trial before signing the paid-service agreement");
        }

        if (placements != null && !placements.isEmpty()) {
            contract.setSignedDocumentPath(burnSignatureIntoCopy(contract, placements));
        }

        contract.setStatus(Contract.ContractStatus.SIGNED);
        contract.setSignedAt(LocalDateTime.now());
        contract.setSignedByName(signedByName);
        contract.setSignedIp(ipAddress);
        Contract saved = contractRepository.save(contract);
        if (contract.getChecklistItem() != null) {
            ChecklistItem item = contract.getChecklistItem();
            item.setStatus(ChecklistItem.ItemStatus.DONE);
            item.setCompletedAt(LocalDateTime.now());
            userRepository.findById(principal.getId()).ifPresent(item::setCompletedBy);
            checklistItemRepository.save(item);
        }
        BusinessWorkspace.LifecycleStage nextStage = contract.getContractType() == Contract.ContractType.TRIAL_AGREEMENT
                ? BusinessWorkspace.LifecycleStage.TRIAL_AGREEMENT_SIGNED
                : BusinessWorkspace.LifecycleStage.CONTRACT_SIGNED;
        lifecycleService.changeStage(contract.getWorkspace(), nextStage, contract.getContractType().name() + "_SIGNED");

        return new ContractResponse(saved);
    }

    private String burnSignatureIntoCopy(Contract contract, List<SignaturePlacementRequest> placements) {
        try {
            byte[] original = Files.readAllBytes(Paths.get(contract.getDocumentPath()));
            String extension = extensionOf(contract.getOriginalFileName());
            byte[] signedBytes;
            if (extension.equalsIgnoreCase("pdf")) {
                signedBytes = documentSigningService.burnIntoPdf(original, placements);
            } else if (isImageExtension(extension)) {
                signedBytes = documentSigningService.burnIntoImage(original, imageFormatOf(extension), placements);
            } else {
                return null;
            }
            Path originalPath = Paths.get(contract.getDocumentPath());
            Path signedPath = originalPath.resolveSibling("signed-" + UUID.randomUUID() + "-" + originalPath.getFileName());
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCompletion(int status) {
                    if (status == STATUS_ROLLED_BACK) {
                        try {
                            Files.deleteIfExists(signedPath);
                        } catch (IOException e) {
                            log.warn("Could not clean up a rolled-back signature file for contract {}", contract.getId(), e);
                        }
                    }
                }
            });
            Files.write(signedPath, signedBytes, StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE);
            return signedPath.toString();
        } catch (IOException e) {
            throw new IllegalStateException("Failed to save signed document", e);
        }
    }

    private String extensionOf(String filename) {
        if (filename == null || !filename.contains(".")) {
            return "";
        }
        return filename.substring(filename.lastIndexOf('.') + 1);
    }

    private boolean isImageExtension(String extension) {
        return extension.equalsIgnoreCase("png") || extension.equalsIgnoreCase("jpg") || extension.equalsIgnoreCase("jpeg");
    }

    private String imageFormatOf(String extension) {
        return extension.equalsIgnoreCase("png") ? "png" : "jpg";
    }

    private void assertCanAccessWorkspace(UUID workspaceId) {
        UserPrincipal principal = currentPrincipal();
        if (principal.getRole() == User.Role.ADMIN) {
            return;
        }
        if (principal.getRole() == User.Role.CLIENT && workspaceId.equals(principal.getWorkspaceId())) {
            return;
        }
        boolean assigned = assignmentRepository.findByEmployeeId(principal.getId()).stream()
                .anyMatch(a -> a.getWorkspace().getId().equals(workspaceId));
        if (assigned) {
            return;
        }
        throw new AccessDeniedException("Not authorized for this workspace's contracts");
    }

    private UserPrincipal currentPrincipal() {
        return (UserPrincipal) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
    }
}
