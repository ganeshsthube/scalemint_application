package com.scalemint.backend.dto;

import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class UpdateChecklistStepCheckRequest {
    @NotNull
    private Boolean checked;
}
