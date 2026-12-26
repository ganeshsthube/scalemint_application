package com.scalemint.backend.dto;

import com.scalemint.backend.entity.Lead;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class CreateLeadRequest {

    @NotBlank
    private String name;

    private String phone;
    private String email;

    @NotNull
    private Lead.LeadSource source;

    private String campaignName;
    private String serviceLine;
    private String location;
    private String notes;
    private String currentlyInsured;
    private String purchaseTimeline;
    private java.time.Instant sourceSubmittedAt;
    private String externalLeadId;
    private String consentText;
    private java.time.Instant consentTimestamp;
    private java.util.Map<String, String> customFields;
    private java.util.Map<String, String> attribution;
}
