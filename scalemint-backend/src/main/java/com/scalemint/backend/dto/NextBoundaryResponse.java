package com.scalemint.backend.dto;

import lombok.Getter;

import java.time.LocalDate;

@Getter
public class NextBoundaryResponse {
    private final LocalDate nextBoundary;

    public NextBoundaryResponse(LocalDate nextBoundary) {
        this.nextBoundary = nextBoundary;
    }
}
