package com.scalemint.backend.controller;

import com.scalemint.backend.dto.ChatConversationResponse;
import com.scalemint.backend.service.WorkspaceChatService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/chat")
@RequiredArgsConstructor
public class ChatInboxController {
    private final WorkspaceChatService chatService;

    @GetMapping("/inbox")
    public List<ChatConversationResponse> inbox() {
        return chatService.inbox();
    }
}
