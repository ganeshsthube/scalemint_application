package com.scalemint.backend.dto;

import com.scalemint.backend.entity.Trial;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class UpdateTrialStatusRequest {
    private Trial.DeliverableStatus websiteStatus;
    private Trial.DeliverableStatus gbpStatus;
}
