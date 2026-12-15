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

    // Optional - if the client's website form passes a campaign identifier (e.g. a hidden field
    // or UTM param). Leads with none fall into a single "Website - General" bucket instead.
    private String campaignName;
}
