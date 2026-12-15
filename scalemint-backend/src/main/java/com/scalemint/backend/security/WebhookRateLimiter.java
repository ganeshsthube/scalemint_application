package com.scalemint.backend.security;

import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.HashMap;
import java.util.Map;

@Component
public class WebhookRateLimiter {

    private static final int MAX_PER_MINUTE = 20;
    private static final int MAX_KEYS = 10_000;

    private final Map<String, Integer> counts = new HashMap<>();
    private long minute = -1;

    public boolean allow(String key) {
        return allow(key, MAX_PER_MINUTE);
    }

    public synchronized boolean allow(String key, int limit) {
        long currentMinute = Instant.now().getEpochSecond() / 60;
        if (minute != currentMinute) {
            counts.clear();
            minute = currentMinute;
        }
        Integer count = counts.get(key);
        if (count == null && counts.size() >= MAX_KEYS) {
            return false;
        }
        if (count != null && count >= limit) {
            return false;
        }
        counts.put(key, count == null ? 1 : count + 1);
        return true;
    }
}
