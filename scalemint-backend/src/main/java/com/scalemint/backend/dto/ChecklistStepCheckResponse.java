package com.scalemint.backend.dto;

import com.scalemint.backend.entity.ChecklistStepCheck;
import lombok.Getter;

import java.time.LocalDateTime;

@Getter
public class ChecklistStepCheckResponse {
    private final String key;
    private final String label;
    private final String guidance;
    private final boolean checked;
    private final LocalDateTime updatedAt;
    private final String updatedByName;

    public ChecklistStepCheckResponse(String key, String label, String guidance, ChecklistStepCheck check) {
        this.key = key;
        this.label = label;
        this.guidance = guidance;
        this.checked = check != null && check.isChecked();
        this.updatedAt = check == null ? null : check.getUpdatedAt();
        this.updatedByName = check == null || check.getUpdatedBy() == null ? null
                : (check.getUpdatedBy().getName() == null ? check.getUpdatedBy().getEmail() : check.getUpdatedBy().getName());
    }
}
