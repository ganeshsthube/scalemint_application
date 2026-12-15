package com.scalemint.backend.controller;

import com.scalemint.backend.dto.ContractResponse;
import com.scalemint.backend.dto.SignContractRequest;
import com.scalemint.backend.entity.Contract;
import com.scalemint.backend.service.ContractService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.InputStreamResource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.UUID;

@RestController
@RequiredArgsConstructor
public class ContractController {

    private final ContractService contractService;

    @PostMapping(value = "/api/workspaces/{workspaceId}/contract/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('ADMIN')")
    public ContractResponse upload(@PathVariable UUID workspaceId,
                                    @RequestParam(required = false) UUID checklistItemId,
                                    @RequestParam Contract.ContractType contractType,
                                    @RequestParam MultipartFile file) {
        return contractService.upload(workspaceId, checklistItemId, contractType, file);
    }

    @GetMapping("/api/workspaces/{workspaceId}/contracts")
    public List<ContractResponse> list(@PathVariable UUID workspaceId) {
        return contractService.listForWorkspace(workspaceId);
    }

    @GetMapping("/api/checklist/{checklistItemId}/contract")
    public ContractResponse getForChecklistItem(@PathVariable UUID checklistItemId) {
        return contractService.getForChecklistItem(checklistItemId);
    }

    @GetMapping("/api/contracts/{contractId}/file")
    public ResponseEntity<InputStreamResource> downloadFile(@PathVariable UUID contractId) {
        Contract contract = contractService.getContractForDownload(contractId);
        InputStreamResource resource = new InputStreamResource(contractService.openFileStream(contract));

        ContentDisposition disposition = ContentDisposition.inline()
                .filename(contract.getOriginalFileName() != null ? contract.getOriginalFileName() : "contract")
                .build();

        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition.toString())
                .contentType(MediaType.parseMediaType(contractService.probeContentType(contract)))
                .body(resource);
    }

    @PostMapping("/api/contracts/{contractId}/sign")
    @PreAuthorize("hasRole('CLIENT')")
    public ContractResponse sign(@PathVariable UUID contractId,
                                  @Valid @RequestBody SignContractRequest request,
                                  HttpServletRequest httpRequest) {
        return contractService.sign(contractId, request.getSignedByName(), request.getPlacements(), httpRequest.getRemoteAddr());
    }
}
