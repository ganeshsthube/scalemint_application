package com.scalemint.backend.repository;

import com.scalemint.backend.entity.ChecklistStepCheck;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ChecklistStepCheckRepository extends JpaRepository<ChecklistStepCheck, UUID> {
    List<ChecklistStepCheck> findByChecklistItemId(UUID checklistItemId);
    Optional<ChecklistStepCheck> findByChecklistItemIdAndCheckKey(UUID checklistItemId, String checkKey);
}
