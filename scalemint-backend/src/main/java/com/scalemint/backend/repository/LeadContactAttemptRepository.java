package com.scalemint.backend.repository;

import com.scalemint.backend.entity.LeadContactAttempt;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.EntityGraph;

import java.util.List;
import java.util.UUID;

public interface LeadContactAttemptRepository extends JpaRepository<LeadContactAttempt, UUID> {
    @EntityGraph(attributePaths = "createdBy")
    List<LeadContactAttempt> findTop100ByLeadIdOrderByAttemptedAtDescIdDesc(UUID leadId);
}
