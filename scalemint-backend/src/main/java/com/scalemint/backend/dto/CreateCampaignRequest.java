package com.scalemint.backend.dto;

import com.scalemint.backend.entity.Lead;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class CreateCampaignRequest {

    @NotBlank
    private String name;

    @NotNull
    private Lead.LeadSource source;
}
