package com.scalemint.backend.dto;

import com.scalemint.backend.entity.ChecklistItem;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class UpdateChecklistStatusRequest {

    @NotNull
    private ChecklistItem.ItemStatus status;
}
