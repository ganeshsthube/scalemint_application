package com.scalemint.backend.repository;

import com.scalemint.backend.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.EntityGraph;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface UserRepository extends JpaRepository<User, UUID> {
    @EntityGraph(attributePaths = "employeeRoleDefinition")
    Optional<User> findByEmail(String email);
    Optional<User> findByEmailIgnoreCase(String email);
    boolean existsByRole(User.Role role);
    List<User> findByRole(User.Role role);
    Optional<User> findByWorkspaceIdAndRole(UUID workspaceId, User.Role role);
    List<User> findByWorkspaceIdAndRoleOrderByCreatedAtAsc(UUID workspaceId, User.Role role);
    void deleteByWorkspaceIdAndRole(UUID workspaceId, User.Role role);
}
