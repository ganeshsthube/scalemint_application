package com.scalemint.backend.dto;

import com.scalemint.backend.entity.BusinessWorkspace;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class UpdateWorkspaceProfileRequest {
    private String businessName;
    private String country;
    private String timeZone;
    private String industry;
    private BusinessWorkspace.Currency currency;
    private String contactName;
    private String contactEmail;
    private String contactPhone;
    private String source;
}
