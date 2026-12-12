package com.skybook.exception;

import java.time.Instant;

public record ApiError(int status, String error, String message, Instant timestamp) {
}