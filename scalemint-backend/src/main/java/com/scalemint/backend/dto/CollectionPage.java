package com.scalemint.backend.dto;

import java.util.List;

public record CollectionPage<T>(List<T> items, int page, int size, long total, int totalPages) {
}
