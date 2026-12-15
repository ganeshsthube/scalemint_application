package com.scalemint.backend.dto;

import com.scalemint.backend.entity.Contract;
import lombok.Getter;

import java.time.LocalDateTime;
import java.util.UUID;

@Getter
public class ContractResponse {
    private final UUID id;
    private final UUID workspaceId;
    private final UUID checklistItemId;
    private final Contract.ContractType contractType;
    private final Contract.ContractStatus status;
    private final String originalFileName;
    private final String uploadedByName;
    private final LocalDateTime sentAt;
    private final LocalDateTime signedAt;
    private final String signedByName;

    public ContractResponse(Contract contract) {
        this.id = contract.getId();
        this.workspaceId = contract.getWorkspace().getId();
        this.checklistItemId = contract.getChecklistItem() != null ? contract.getChecklistItem().getId() : null;
        this.contractType = contract.getContractType();
        this.status = contract.getStatus();
        this.originalFileName = contract.getOriginalFileName();
        this.uploadedByName = contract.getUploadedBy() != null
                ? (contract.getUploadedBy().getName() != null ? contract.getUploadedBy().getName() : contract.getUploadedBy().getEmail())
                : null;
        this.sentAt = contract.getSentAt();
        this.signedAt = contract.getSignedAt();
        this.signedByName = contract.getSignedByName();
    }
}
