CREATE TABLE post_mark (
    post_id bigint NOT NULL REFERENCES post(id) ON DELETE CASCADE,
    user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind varchar(8) NOT NULL CHECK (kind IN ('LIKE','SAVE')),
    PRIMARY KEY(post_id,user_id,kind)
);
CREATE INDEX post_mark_owner ON post_mark(user_id,kind,post_id);

CREATE TABLE post_choice (
    post_id bigint NOT NULL REFERENCES post(id) ON DELETE CASCADE,
    slot smallint NOT NULL CHECK (slot BETWEEN 1 AND 5),
    label varchar(60) NOT NULL CHECK (length(trim(label)) > 0),
    PRIMARY KEY(post_id,slot),
    UNIQUE(post_id,label)
);
CREATE TABLE post_vote (
    post_id bigint NOT NULL,
    user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    slot smallint NOT NULL,
    PRIMARY KEY(post_id,user_id),
    FOREIGN KEY(post_id,slot) REFERENCES post_choice(post_id,slot) ON DELETE CASCADE
);
CREATE TABLE post_reply (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    post_id bigint NOT NULL REFERENCES post(id) ON DELETE CASCADE,
    author_id bigint REFERENCES users(id) ON DELETE SET NULL,
    content varchar(500) NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    edited_at timestamptz,
    admin_edited boolean NOT NULL DEFAULT false
);
CREATE INDEX replies_by_post ON post_reply(post_id,id);
CREATE TABLE post_reply_revision (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    reply_id bigint NOT NULL REFERENCES post_reply(id) ON DELETE CASCADE,
    editor_id bigint REFERENCES users(id) ON DELETE SET NULL,
    previous_content varchar(500) NOT NULL,
    edited_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_post_reply_revision_reply_id ON post_reply_revision(reply_id);
CREATE INDEX ix_post_vote_user_id ON post_vote(user_id);
CREATE INDEX ix_post_reply_author_id ON post_reply(author_id);
