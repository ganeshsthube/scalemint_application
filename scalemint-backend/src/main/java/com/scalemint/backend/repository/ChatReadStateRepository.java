package com.scalemint.backend.repository;

import com.scalemint.backend.entity.ChatReadState;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface ChatReadStateRepository extends JpaRepository<ChatReadState, UUID> {
    Optional<ChatReadState> findByUserIdAndConversationKey(UUID userId, String conversationKey);
}
