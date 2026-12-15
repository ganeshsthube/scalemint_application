package com.scalemint.backend.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import lombok.Getter;
import lombok.Setter;

import java.util.List;

@Getter
@Setter
public class SignContractRequest {

    @NotBlank
    private String signedByName;

    // Only set for PDF/image contracts, where the client dragged a generated signature
    // onto the document. Left null/empty for file types that can't be visually stamped (e.g. DOCX).
    private List<@Valid SignaturePlacementRequest> placements;
}
