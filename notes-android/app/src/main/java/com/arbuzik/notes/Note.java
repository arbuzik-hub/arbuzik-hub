package com.arbuzik.notes;

public final class Note {
    public final long id;
    public final String text;
    public final long updatedAt;

    public Note(long id, String text, long updatedAt) {
        this.id = id;
        this.text = text;
        this.updatedAt = updatedAt;
    }
}
