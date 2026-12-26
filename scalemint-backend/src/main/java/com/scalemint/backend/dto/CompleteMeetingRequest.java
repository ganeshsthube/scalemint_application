package com.scalemint.backend.dto;

import com.scalemint.backend.entity.Meeting;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class CompleteMeetingRequest {

    @NotNull
    private Meeting.MeetingStatus status;

    private String outcome;

    private String notes;
}
