package com.arbuzik.notes;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;

import java.util.ArrayList;
import java.util.List;

public final class NotesDbHelper extends SQLiteOpenHelper {
    private static final String DATABASE_NAME = "notes.db";
    private static final int DATABASE_VERSION = 1;
    private static final String TABLE_NOTES = "notes";
    private static final String COLUMN_ID = "id";
    private static final String COLUMN_TEXT = "text";
    private static final String COLUMN_UPDATED_AT = "updated_at";

    public NotesDbHelper(Context context) {
        super(context, DATABASE_NAME, null, DATABASE_VERSION);
    }

    @Override
    public void onCreate(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE " + TABLE_NOTES + " ("
                + COLUMN_ID + " INTEGER PRIMARY KEY AUTOINCREMENT, "
                + COLUMN_TEXT + " TEXT NOT NULL, "
                + COLUMN_UPDATED_AT + " INTEGER NOT NULL)");
    }

    @Override
    public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {
    }

    public long addNote(String text) {
        ContentValues values = new ContentValues();
        values.put(COLUMN_TEXT, text);
        values.put(COLUMN_UPDATED_AT, System.currentTimeMillis());
        return getWritableDatabase().insertOrThrow(TABLE_NOTES, null, values);
    }

    public int updateNote(long id, String text) {
        ContentValues values = new ContentValues();
        values.put(COLUMN_TEXT, text);
        values.put(COLUMN_UPDATED_AT, System.currentTimeMillis());
        return getWritableDatabase().update(
                TABLE_NOTES,
                values,
                COLUMN_ID + " = ?",
                new String[]{String.valueOf(id)}
        );
    }

    public int deleteNote(long id) {
        return getWritableDatabase().delete(
                TABLE_NOTES,
                COLUMN_ID + " = ?",
                new String[]{String.valueOf(id)}
        );
    }

    public List<Note> getAllNotes() {
        List<Note> result = new ArrayList<>();
        Cursor cursor = getReadableDatabase().query(
                TABLE_NOTES,
                new String[]{COLUMN_ID, COLUMN_TEXT, COLUMN_UPDATED_AT},
                null,
                null,
                null,
                null,
                COLUMN_UPDATED_AT + " DESC"
        );
        try {
            int idIndex = cursor.getColumnIndexOrThrow(COLUMN_ID);
            int textIndex = cursor.getColumnIndexOrThrow(COLUMN_TEXT);
            int updatedAtIndex = cursor.getColumnIndexOrThrow(COLUMN_UPDATED_AT);
            while (cursor.moveToNext()) {
                result.add(new Note(
                        cursor.getLong(idIndex),
                        cursor.getString(textIndex),
                        cursor.getLong(updatedAtIndex)
                ));
            }
        } finally {
            cursor.close();
        }
        return result;
    }
}
