package com.scalemint.backend.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class WebhookLeadRequest {

    @NotBlank
    private String name;

    private String phone;
    private String email;
    private String currentlyInsured;
    private String purchaseTimeline;
    private String serviceLine;
    private String location;
    private String consentText;
    private java.time.Instant consentTimestamp;
    private java.time.Instant sourceSubmittedAt;
    private String submissionId;
    private java.util.Map<String, String> customFields;
    private java.util.Map<String, String> attribution;

    // Optional - if the client's website form passes a campaign identifier (e.g. a hidden field
    // or UTM param). Leads with none fall into a single "Website - General" bucket instead.
    private String campaignName;
}
