package com.scalemint.backend.controller;

import com.scalemint.backend.dto.ClientIntakeFormResponse;
import com.scalemint.backend.dto.UpdateClientIntakeFormRequest;
import com.scalemint.backend.service.ClientIntakeFormService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.UUID;

@RestController
@RequestMapping("/api/workspaces/{workspaceId}/intake-form")
@RequiredArgsConstructor
public class ClientIntakeFormController {

    private final ClientIntakeFormService intakeFormService;

    @GetMapping
    public ClientIntakeFormResponse get(@PathVariable UUID workspaceId) {
        return intakeFormService.getForWorkspace(workspaceId);
    }

    @PatchMapping
    public ClientIntakeFormResponse update(@PathVariable UUID workspaceId,
                                          @jakarta.validation.Valid @RequestBody UpdateClientIntakeFormRequest request) {
        return intakeFormService.update(workspaceId, request);
    }

    @PostMapping(value = "/logo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ClientIntakeFormResponse uploadLogo(@PathVariable UUID workspaceId, @RequestParam MultipartFile file) {
        return intakeFormService.uploadLogo(workspaceId, file);
    }
}
