package com.scalemint.backend.repository;

import com.scalemint.backend.entity.ClientIntakeForm;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface ClientIntakeFormRepository extends JpaRepository<ClientIntakeForm, UUID> {
    Optional<ClientIntakeForm> findByWorkspaceId(UUID workspaceId);
    void deleteByWorkspaceId(UUID workspaceId);
}
