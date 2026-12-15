package com.scalemint.backend.dto;

import com.scalemint.backend.entity.BusinessWorkspace;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class UpdateStageRequest {

    @NotNull
    private BusinessWorkspace.LifecycleStage lifecycleStage;
}
