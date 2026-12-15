package com.scalemint.backend.repository;

import com.scalemint.backend.entity.PrivateChatMessage;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;
import java.time.Instant;

public interface PrivateChatMessageRepository extends JpaRepository<PrivateChatMessage, UUID> {
    @Query("select m from PrivateChatMessage m where (m.senderId = :viewer and m.recipientId = :peer) or (m.senderId = :peer and m.recipientId = :viewer) order by m.createdAt desc")
    Page<PrivateChatMessage> findConversation(@Param("viewer") UUID viewer, @Param("peer") UUID peer, Pageable pageable);

    @Query("select m from PrivateChatMessage m where ((m.senderId = :viewer and m.recipientId = :peer) or (m.senderId = :peer and m.recipientId = :viewer)) and lower(m.body) like lower(concat('%', :query, '%')) order by m.createdAt desc")
    Page<PrivateChatMessage> searchConversation(@Param("viewer") UUID viewer, @Param("peer") UUID peer,
            @Param("query") String query, Pageable pageable);

    @Query("select m from PrivateChatMessage m where (m.senderId = :viewer and m.recipientId = :peer) or (m.senderId = :peer and m.recipientId = :viewer) order by m.createdAt desc")
    List<PrivateChatMessage> findLatest(@Param("viewer") UUID viewer, @Param("peer") UUID peer, Pageable pageable);
    long countBySenderIdAndRecipientIdAndCreatedAtAfter(UUID senderId, UUID recipientId, Instant createdAt);
}
