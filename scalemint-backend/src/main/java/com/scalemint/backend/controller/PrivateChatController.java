package com.scalemint.backend.controller;

import com.scalemint.backend.dto.CollectionPage;
import com.scalemint.backend.dto.CreateWorkspaceChatMessageRequest;
import com.scalemint.backend.dto.PrivateChatMessageResponse;
import com.scalemint.backend.entity.PrivateChatAttachment;
import com.scalemint.backend.service.WorkspaceChatService;
import com.scalemint.backend.service.FileStorage;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.InputStreamResource;
import org.springframework.core.io.Resource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/chat/private")
@RequiredArgsConstructor
public class PrivateChatController {
    private final WorkspaceChatService chatService;
    private final FileStorage fileStorage;

    @GetMapping("/{participantId}/messages")
    public CollectionPage<PrivateChatMessageResponse> messages(@PathVariable UUID participantId,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "50") int size,
            @RequestParam(required = false) String q) {
        return chatService.privateMessages(participantId, page, size, q);
    }

    @PostMapping("/{participantId}/read")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void markRead(@PathVariable UUID participantId) {
        chatService.markPrivateRead(participantId);
    }

    @PostMapping(value = "/{participantId}/messages", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public PrivateChatMessageResponse send(@PathVariable UUID participantId,
            @Valid @RequestPart("message") CreateWorkspaceChatMessageRequest request,
            @RequestPart(value = "images", required = false) List<MultipartFile> images) {
        return chatService.sendPrivate(participantId, request, images);
    }

    @GetMapping("/attachments/{attachmentId}")
    public ResponseEntity<Resource> attachment(@PathVariable UUID attachmentId) {
        PrivateChatAttachment attachment = chatService.getPrivateAttachment(attachmentId);
        if (!fileStorage.exists(attachment.getFilePath())) return ResponseEntity.notFound().build();
        InputStreamResource resource;
        try {
            resource = new InputStreamResource(fileStorage.open(attachment.getFilePath()));
        } catch (IOException exception) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(attachment.getMediaType()))
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.inline().filename(attachment.getOriginalFileName()).build().toString())
                .header("X-Content-Type-Options", "nosniff").body(resource);
    }
}
