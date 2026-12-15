package com.scalemint.backend.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class CreateServicePauseRequest {
    @NotBlank
    @Size(max = 500)
    private String reason;
}
