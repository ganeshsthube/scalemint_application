package com.scalemint.backend.dto;

import lombok.Getter;

import java.util.List;

@Getter
public class LeadImportResponse {
    private final int imported;
    private final int duplicates;
    private final int invalid;
    private final List<String> errors;
    private final int customFieldsSaved;

    public LeadImportResponse(int imported, int duplicates, int invalid, List<String> errors) {
        this(imported, duplicates, invalid, errors, 0);
    }

    public LeadImportResponse(int imported, int duplicates, int invalid, List<String> errors, int customFieldsSaved) {
        this.imported = imported;
        this.duplicates = duplicates;
        this.invalid = invalid;
        this.errors = errors;
        this.customFieldsSaved = customFieldsSaved;
    }
}
