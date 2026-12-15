package com.scalemint.backend.repository;

import com.scalemint.backend.entity.EmployeeRoleDefinition;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface EmployeeRoleDefinitionRepository extends JpaRepository<EmployeeRoleDefinition, UUID> {
    List<EmployeeRoleDefinition> findAllByOrderByNameAsc();
    Optional<EmployeeRoleDefinition> findByCode(String code);
    boolean existsByCode(String code);
}
