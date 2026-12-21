package com.hackhu.hp.domain.post.service;

import com.hackhu.hp.domain.post.dto.BoardActivity.*;
import com.hackhu.hp.domain.post.dto.PostDetailResponse;
import com.hackhu.hp.domain.post.entity.BoardType;
import com.hackhu.hp.domain.post.exception.PostErrorCode;
import com.hackhu.hp.domain.post.repository.PostRepository;
import com.hackhu.hp.global.auth.LoginUser;
import com.hackhu.hp.global.error.BusinessException;
import com.hackhu.hp.global.error.CommonErrorCode;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
@RequiredArgsConstructor
@PreAuthorize("hasRole('MEMBER')")
@Transactional
public class BoardActivityService {
    private final NamedParameterJdbcTemplate sql;
    private final PostRepository posts;
    private final FreePostService freePosts;
    private static final String FILTER =
            """
            FROM post p LEFT JOIN users u ON u.id=p.author_id AND u.withdrawn_at IS NULL
            WHERE p.board_type=:section AND (:postId=0 OR p.id=:postId)
            AND (:mine=false OR p.author_id=:uid)
            AND (:saved=false OR EXISTS (SELECT 1 FROM post_mark WHERE post_id=p.id AND user_id=:uid AND kind='SAVE'))
            AND (:q='' OR strpos(lower(p.title),lower(:q))>0 OR strpos(lower(u.name),lower(:q))>0
            OR (:section='FREE' AND strpos(lower(p.content),lower(:q))>0))
            AND (:category='' OR :category=CASE
            WHEN p.title ~* '(세미나|발표|강연)' THEN '세미나'
            WHEN p.title ~* '(회고|기록|라이트업|write.?up)' THEN '기록'
            WHEN p.title ~* '(ctf|대회)' THEN 'CTF' ELSE '스터디' END)
            """;

    @Transactional(readOnly = true)
    public Page list(
            LoginUser user,
            Section section,
            int page,
            String q,
            boolean saved,
            boolean mine,
            String category,
            long postId) {
        var args =
                Map.of(
                        "section",
                        section.name(),
                        "uid",
                        user.id(),
                        "mine",
                        mine,
                        "saved",
                        saved,
                        "q",
                        q.strip(),
                        "category",
                        category,
                        "postId",
                        postId,
                        "offset",
                        20L * page);
        long total = sql.queryForObject("SELECT count(*) " + FILTER, args, Long.class);
        var choices = new HashMap<Long, List<Choice>>();
        var items =
                sql.query(
                        """
                        SELECT p.*, u.name,
                        EXISTS(SELECT 1 FROM post_mark WHERE post_id=p.id AND user_id=:uid AND kind='LIKE') liked,
                        EXISTS(SELECT 1 FROM post_mark WHERE post_id=p.id AND user_id=:uid AND kind='SAVE') saved,
                        (SELECT count(*) FROM post_mark WHERE post_id=p.id AND kind='LIKE') likes,
                        (SELECT count(*) FROM post_reply WHERE post_id=p.id) replies
                        """
                                + FILTER
                                + " ORDER BY p.created_at DESC,p.id DESC LIMIT 20 OFFSET :offset",
                        args,
                        (r, n) -> {
                            long id = r.getLong("id");
                            return new Item(
                                    id,
                                    r.getString("title"),
                                    r.getString("content"),
                                    r.getLong("author_id"),
                                    r.getString("name"),
                                    r.getTimestamp("created_at").toInstant(),
                                    r.getTimestamp("updated_at").toInstant(),
                                    r.getBoolean("liked"),
                                    r.getBoolean("saved"),
                                    r.getLong("likes"),
                                    r.getLong("replies"),
                                    choices.computeIfAbsent(id, k -> new ArrayList<>()));
                        });
        if (section == Section.FREE && !items.isEmpty()) {
            sql.query(
                    """
                    SELECT c.post_id,c.slot,c.label,count(v.user_id) votes,bool_or(v.user_id=:uid) selected
                    FROM post_choice c LEFT JOIN post_vote v USING(post_id,slot)
                    WHERE c.post_id IN (:ids) GROUP BY c.post_id,c.slot,c.label ORDER BY c.slot
                    """,
                    Map.of("uid", user.id(), "ids", choices.keySet()),
                    r -> {
                        choices.get(r.getLong("post_id"))
                                .add(
                                        new Choice(
                                                r.getInt("slot"),
                                                r.getString("label"),
                                                r.getLong("votes"),
                                                r.getBoolean("selected")));
                    });
        }
        return new Page(items, page, 20, total, (total + 19) / 20);
    }

    private void lock(Section section, long id) {
        posts.findForUpdate(id, BoardType.valueOf(section.name()))
                .orElseThrow(() -> new BusinessException(PostErrorCode.POST_NOT_FOUND));
    }

    public void mark(LoginUser user, Section section, long id, Mark mark, boolean active) {
        if (section == Section.ARCHIVE && mark == Mark.LIKE)
            throw new BusinessException(CommonErrorCode.INVALID_INPUT);
        lock(section, id);
        sql.update(
                active
                        ? "INSERT INTO post_mark(post_id,user_id,kind) VALUES(:id,:uid,:kind) ON CONFLICT DO NOTHING"
                        : "DELETE FROM post_mark WHERE post_id=:id AND user_id=:uid AND kind=:kind",
                Map.of("id", id, "uid", user.id(), "kind", mark.name()));
    }

    public PostDetailResponse poll(LoginUser user, Poll request) {
        var labels = request.options().stream().map(String::strip).distinct().toList();
        if (labels.size() != request.options().size())
            throw new BusinessException(CommonErrorCode.INVALID_INPUT);
        var post = freePosts.create(user, request.post());
        posts.flush();
        for (int i = 0; i < labels.size(); i++)
            sql.update(
                    "INSERT INTO post_choice(post_id,slot,label) VALUES(:id,:slot,:label)",
                    Map.of("id", post.id(), "slot", i + 1, "label", labels.get(i)));
        return post;
    }

    public void vote(LoginUser user, long id, Integer slot) {
        lock(Section.FREE, id);
        if (slot == null) {
            sql.update(
                    "DELETE FROM post_vote WHERE post_id=:id AND user_id=:uid",
                    Map.of("id", id, "uid", user.id()));
            return;
        }
        int changed =
                sql.update(
                        """
                        INSERT INTO post_vote(post_id,user_id,slot)
                        SELECT post_id,:uid,slot FROM post_choice WHERE post_id=:id AND slot=:slot
                        ON CONFLICT(post_id,user_id) DO UPDATE SET slot=excluded.slot
                        """,
                        Map.of("uid", user.id(), "id", id, "slot", slot));
        if (changed == 0) throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    }

    private static Reply read(ResultSet r, int row) throws SQLException {
        var edited = r.getTimestamp("edited_at");
        return new Reply(
                r.getLong("id"),
                r.getLong("post_id"),
                r.getObject("author_id", Long.class),
                r.getString("name"),
                r.getString("content"),
                r.getTimestamp("created_at").toInstant(),
                edited == null ? null : edited.toInstant(),
                r.getBoolean("admin_edited"));
    }

    private static final String REPLIES =
            """
            SELECT r.*,u.name FROM post_reply r JOIN post p ON p.id=r.post_id AND p.board_type='FREE'
            LEFT JOIN users u ON u.id=r.author_id AND u.withdrawn_at IS NULL
            """;

    @Transactional(readOnly = true)
    public List<Reply> replies(Long id, long after) {
        if (id == null)
            return sql.query(
                    REPLIES + " ORDER BY r.id DESC LIMIT 3", Map.of(), BoardActivityService::read);
        posts.findByIdAndBoardType(id, BoardType.FREE)
                .orElseThrow(() -> new BusinessException(PostErrorCode.POST_NOT_FOUND));
        return sql.query(
                REPLIES + " WHERE r.post_id=:id AND r.id>:after ORDER BY r.id LIMIT 50",
                Map.of("id", id, "after", after),
                BoardActivityService::read);
    }

    public Reply reply(LoginUser user, long id, String content) {
        lock(Section.FREE, id);
        long replyId =
                sql.queryForObject(
                        "INSERT INTO post_reply(post_id,author_id,content) VALUES(:id,:uid,:body) RETURNING id",
                        Map.of("id", id, "uid", user.id(), "body", content.strip()),
                        Long.class);
        return sql.queryForObject(
                REPLIES + " WHERE r.id=:reply",
                Map.of("reply", replyId),
                BoardActivityService::read);
    }

    public void change(LoginUser user, long id, long replyId, String content) {
        lock(Section.FREE, id);
        var args = new HashMap<String, Object>();
        args.put("id", id);
        args.put("reply", replyId);
        args.put("uid", user.id());
        var rows =
                sql.query(
                        REPLIES + " WHERE r.post_id=:id AND r.id=:reply",
                        args,
                        BoardActivityService::read);
        if (rows.isEmpty()) throw new BusinessException(PostErrorCode.POST_NOT_FOUND);
        boolean other = !Objects.equals(rows.getFirst().authorId(), user.id());
        if (other && !user.isAdmin()) throw new BusinessException(PostErrorCode.POST_FORBIDDEN);
        if (content == null) {
            sql.update("DELETE FROM post_reply WHERE id=:reply AND post_id=:id", args);
            if (other) logAdminAction(user, id, replyId, rows.getFirst().authorId(), "삭제");
            return;
        }
        args.put("other", other);
        args.put("body", content.strip());
        sql.update(
                "INSERT INTO post_reply_revision(reply_id,editor_id,previous_content) SELECT id,:uid,content FROM post_reply WHERE id=:reply",
                args);
        sql.update(
                "UPDATE post_reply SET content=:body,admin_edited=admin_edited OR :other,edited_at=now() WHERE id=:reply AND post_id=:id",
                args);
        if (other) logAdminAction(user, id, replyId, rows.getFirst().authorId(), "수정");
    }

    // 감사 로그. 답글 내용은 남기지 않는다.
    private static void logAdminAction(
            LoginUser admin, long postId, long replyId, Long authorId, String action) {
        log.info(
                "관리자가 남의 답글을 {}함 adminId={} postId={} replyId={} authorId={}",
                action,
                admin.id(),
                postId,
                replyId,
                authorId);
    }
}
