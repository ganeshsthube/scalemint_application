package com.scalemint.backend.dto;

import com.scalemint.backend.entity.Lead;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class UpdateLeadStageRequest {

    @NotNull
    private Lead.LeadStage stage;
}
