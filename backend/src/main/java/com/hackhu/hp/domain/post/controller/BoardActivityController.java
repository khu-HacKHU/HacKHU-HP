package com.hackhu.hp.domain.post.controller;

import com.hackhu.hp.domain.post.dto.BoardActivity.*;
import com.hackhu.hp.domain.post.dto.PostDetailResponse;
import com.hackhu.hp.domain.post.service.BoardActivityService;
import com.hackhu.hp.global.auth.CurrentUser;
import com.hackhu.hp.global.auth.LoginUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/member-boards")
@RequiredArgsConstructor
public class BoardActivityController {
    private final BoardActivityService service;

    @GetMapping("/{section}")
    public Page list(
            @CurrentUser LoginUser user,
            @PathVariable Section section,
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "") @Size(max = 100) String q,
            @RequestParam(defaultValue = "false") boolean saved,
            @RequestParam(defaultValue = "false") boolean mine,
            @RequestParam(defaultValue = "") @Pattern(regexp = "|스터디|CTF|세미나|기록") String category,
            @RequestParam(defaultValue = "0") @Min(0) long postId) {
        return service.list(user, section, page, q, saved, mine, category, postId);
    }

    @PutMapping("/{section}/{id}/marks/{mark}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void mark(
            @CurrentUser LoginUser user,
            @PathVariable Section section,
            @PathVariable @Positive long id,
            @PathVariable Mark mark,
            @RequestParam boolean active) {
        service.mark(user, section, id, mark, active);
    }

    @PostMapping("/FREE/polls")
    @ResponseStatus(HttpStatus.CREATED)
    public PostDetailResponse poll(@CurrentUser LoginUser user, @Valid @RequestBody Poll request) {
        return service.poll(user, request);
    }

    @PutMapping("/FREE/{id}/vote")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void vote(
            @CurrentUser LoginUser user,
            @PathVariable @Positive long id,
            @Valid @RequestBody Vote request) {
        service.vote(user, id, request.slot());
    }

    @GetMapping("/FREE/replies")
    public List<Reply> latest() {
        return service.replies(null, 0);
    }

    @GetMapping("/FREE/{id}/replies")
    public List<Reply> replies(
            @PathVariable @Positive long id, @RequestParam(defaultValue = "0") @Min(0) long after) {
        return service.replies(id, after);
    }

    @PostMapping("/FREE/{id}/replies")
    @ResponseStatus(HttpStatus.CREATED)
    public Reply reply(
            @CurrentUser LoginUser user,
            @PathVariable @Positive long id,
            @RequestBody @Valid Message request) {
        return service.reply(user, id, request.content());
    }

    @PutMapping("/FREE/{id}/replies/{replyId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void change(
            @CurrentUser LoginUser user,
            @PathVariable @Positive long id,
            @PathVariable @Positive long replyId,
            @RequestBody @Valid Message request) {
        service.change(user, id, replyId, request.content());
    }

    @DeleteMapping("/FREE/{id}/replies/{replyId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void remove(
            @CurrentUser LoginUser user,
            @PathVariable @Positive long id,
            @PathVariable @Positive long replyId) {
        service.change(user, id, replyId, null);
    }
}
