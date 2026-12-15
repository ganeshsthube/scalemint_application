package com.scalemint.backend.repository;

import com.scalemint.backend.entity.Contract;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ContractRepository extends JpaRepository<Contract, UUID> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select contract from Contract contract where contract.id = :id")
    Optional<Contract> findForSigning(@Param("id") UUID id);

    List<Contract> findByWorkspaceId(UUID workspaceId);
    List<Contract> findByWorkspaceIdAndContractType(UUID workspaceId, Contract.ContractType contractType);
    Optional<Contract> findByChecklistItemId(UUID checklistItemId);
    void deleteByWorkspaceId(UUID workspaceId);
}
