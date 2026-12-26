package com.scalemint.backend.repository;

import com.scalemint.backend.entity.LeadFollowUp;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface LeadFollowUpRepository extends JpaRepository<LeadFollowUp, UUID> {
    @EntityGraph(attributePaths = {"assignedTo", "completedBy", "cancelledBy"})
    List<LeadFollowUp> findByLeadIdOrderByCreatedAtDescIdDesc(UUID leadId);

    Optional<LeadFollowUp> findFirstByLeadIdAndStatusOrderByCreatedAtDesc(UUID leadId, LeadFollowUp.Status status);

    List<LeadFollowUp> findByLeadIdAndStatus(UUID leadId, LeadFollowUp.Status status);

    @EntityGraph(attributePaths = {"lead", "lead.workspace", "assignedTo"})
    List<LeadFollowUp> findByStatusAndDueAtLessThanEqualAndReminderSentAtIsNull(LeadFollowUp.Status status, Instant now);
}
