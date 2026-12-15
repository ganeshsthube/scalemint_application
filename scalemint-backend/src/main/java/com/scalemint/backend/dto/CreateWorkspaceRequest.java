package com.scalemint.backend.dto;

import com.scalemint.backend.entity.BusinessWorkspace;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

import java.util.UUID;

@Getter
@Setter
public class CreateWorkspaceRequest {

    @NotBlank
    private String businessName;

    @NotBlank
    private String country;

    @NotBlank
    private String timeZone;

    // Null defaults to USD (see BusinessWorkspace.currency).
    @NotNull
    private BusinessWorkspace.Currency currency;

    private String contactName;
    private String contactEmail;
    private String contactPhone;
    private String source;
    private UUID salesCloserId;

    // Optional - set to also create the client's login in the same request. Requires
    // contactEmail to be set too.
    private String clientLoginPassword;
}
