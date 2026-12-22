package com.hackhu.hp.domain.post.dto;

import com.hackhu.hp.domain.post.dto.validation.PostContent;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.Instant;
import java.util.List;

public final class BoardActivity {
    private BoardActivity() {}

    public enum Section {
        FREE,
        ARCHIVE
    }

    public enum Mark {
        SAVE,
        LIKE
    }

    public record Choice(int slot, String label, long count, boolean selected) {}

    public record Reply(
            long id,
            long postId,
            Long authorId,
            String name,
            String content,
            Instant createdAt,
            Instant editedAt,
            boolean adminEdited) {}

    public record Item(
            long id,
            String title,
            String content,
            Long authorId,
            String name,
            Instant createdAt,
            Instant updatedAt,
            boolean liked,
            boolean saved,
            long likes,
            long replies,
            List<Choice> choices) {}

    public record Page(
            List<Item> content, int page, int size, long totalElements, long totalPages) {}

    public record Poll(
            @Valid @NotNull PostWriteRequest post,
            @NotNull @Size(min = 2, max = 5)
                    List<@NotBlank @Size(max = 60) @PostContent String> options) {}

    public record Message(@NotBlank @Size(max = 500) @PostContent String content) {}

    public record Vote(@Min(1) @Max(5) Integer slot) {}
}
