package com.scalemint.backend.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class ResetClientPasswordRequest {

    @NotBlank
    @Size(min = 8)
    private String newPassword;
}
