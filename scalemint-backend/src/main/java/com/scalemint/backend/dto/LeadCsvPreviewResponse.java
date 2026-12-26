package com.scalemint.backend.dto;

import lombok.Getter;

import java.util.List;
import java.util.Map;

@Getter
public class LeadCsvPreviewResponse {
    private final List<String> headers;
    private final List<MappingField> mappingFields;
    private final Map<String, String> suggestedMappings;
    private final List<Map<String, String>> sampleRows;
    private final List<String> unmappedHeaders;
    private final long rowCount;
    private final long likelyDuplicateRows;
    private final long rowsMissingContact;

    public LeadCsvPreviewResponse(List<String> headers, List<MappingField> mappingFields, Map<String, String> suggestedMappings,
                                  List<Map<String, String>> sampleRows, List<String> unmappedHeaders,
                                  long rowCount, long likelyDuplicateRows, long rowsMissingContact) {
        this.headers = headers;
        this.mappingFields = mappingFields;
        this.suggestedMappings = suggestedMappings;
        this.sampleRows = sampleRows;
        this.unmappedHeaders = unmappedHeaders;
        this.rowCount = rowCount;
        this.likelyDuplicateRows = likelyDuplicateRows;
        this.rowsMissingContact = rowsMissingContact;
    }

    @Getter
    public static class MappingField {
        private final String key;
        private final String label;
        private final boolean canonical;

        public MappingField(String key, String label, boolean canonical) {
            this.key = key;
            this.label = label;
            this.canonical = canonical;
        }
    }
}
