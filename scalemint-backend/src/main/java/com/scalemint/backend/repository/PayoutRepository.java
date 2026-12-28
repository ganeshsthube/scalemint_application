package com.scalemint.backend.repository;

import com.scalemint.backend.entity.Payout;
import com.scalemint.backend.entity.WorkspaceAssignment;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PayoutRepository extends JpaRepository<Payout, UUID> {
    List<Payout> findByWorkspaceIdOrderByDueDateAsc(UUID workspaceId);
    List<Payout> findByEmployeeIdOrderByDueDateAsc(UUID employeeId);
    List<Payout> findAllByOrderByDueDateAsc();

    boolean existsByWorkspaceIdAndEmployeeIdAndRoleAndServiceMonthNumberIsNull(
            UUID workspaceId, UUID employeeId, String role);

    Optional<Payout> findByWorkspaceIdAndEmployeeIdAndRoleAndServiceMonthNumber(
            UUID workspaceId, UUID employeeId, String role, Integer serviceMonthNumber);

    Optional<Payout> findByWorkspaceIdAndEmployeeIdAndRoleAndServiceMonthNumberAndComponent(
            UUID workspaceId, UUID employeeId, String role, Integer serviceMonthNumber,
            Payout.PayoutComponent component);

    boolean existsByWorkspaceIdAndEmployeeIdAndRoleAndServiceMonthNumberIsNullAndComponent(
            UUID workspaceId, UUID employeeId, String role, Payout.PayoutComponent component);

    Optional<Payout> findByWorkspaceIdAndEmployeeIdAndRoleAndServiceMonthNumberIsNullAndComponent(
            UUID workspaceId, UUID employeeId, String role, Payout.PayoutComponent component);

    void deleteByWorkspaceId(UUID workspaceId);

    void deleteByWorkspaceIdAndEmployeeIdAndRoleAndStatus(
            UUID workspaceId, UUID employeeId, String role, Payout.PayoutStatus status);
}
