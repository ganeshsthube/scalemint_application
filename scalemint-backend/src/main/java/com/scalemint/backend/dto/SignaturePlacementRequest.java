package com.scalemint.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class SignaturePlacementRequest {

    @Min(0)
    private int pageNumber;

    // Explicit @JsonProperty: getXPercent()/getYPercent() trip the classic JavaBeans rule where a
    // property name starting with two uppercase letters (X, P) is NOT decapitalized, so Jackson
    // would otherwise bind these to "XPercent"/"YPercent" instead of "xPercent"/"yPercent".
    @JsonProperty("xPercent")
    @DecimalMin("0.0")
    @DecimalMax("1.0")
    private double xPercent;

    @JsonProperty("yPercent")
    @DecimalMin("0.0")
    @DecimalMax("1.0")
    private double yPercent;

    @DecimalMin("0.0")
    @DecimalMax("1.0")
    private double widthPercent;

    @NotBlank
    private String signatureImageBase64;
}
