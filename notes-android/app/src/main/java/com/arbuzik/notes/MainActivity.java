package com.arbuzik.notes;

import android.app.Activity;
import android.app.AlertDialog;
import android.os.Bundle;
import android.text.InputType;
import android.view.Gravity;
import android.widget.ArrayAdapter;
import android.widget.EditText;
import android.widget.ListView;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;

public final class MainActivity extends Activity {
    private final List<Note> notes = new ArrayList<>();
    private NotesDbHelper dbHelper;
    private ArrayAdapter<String> adapter;
    private SimpleDateFormat dateFormat;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);
        dbHelper = new NotesDbHelper(this);
        dateFormat = new SimpleDateFormat("dd.MM.yyyy HH:mm", Locale.getDefault());
        adapter = new ArrayAdapter<>(this, android.R.layout.simple_list_item_1, new ArrayList<String>());
        adapter.setNotifyOnChange(false);

        ListView listView = findViewById(R.id.notesList);
        listView.setAdapter(adapter);
        listView.setEmptyView(findViewById(R.id.emptyView));
        listView.setOnItemClickListener((parent, view, position, id) ->
                showNoteDialog(notes.get(position)));
        listView.setOnItemLongClickListener((parent, view, position, id) -> {
            showDeleteDialog(notes.get(position));
            return true;
        });
        findViewById(R.id.addButton).setOnClickListener(v -> showNoteDialog(null));
        reloadNotes();
    }

    private void showNoteDialog(Note note) {
        boolean editing = note != null;
        EditText input = new EditText(this);
        input.setHint(R.string.note_hint);
        input.setInputType(InputType.TYPE_CLASS_TEXT
                | InputType.TYPE_TEXT_FLAG_MULTI_LINE
                | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        input.setMinLines(3);
        input.setMaxLines(8);
        input.setGravity(Gravity.TOP | Gravity.START);
        if (editing) {
            input.setText(note.text);
            input.setSelection(note.text.length());
        }

        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle(editing ? R.string.edit_note : R.string.add_note)
                .setView(input)
                .setPositiveButton(R.string.save, null)
                .setNegativeButton(R.string.cancel, null)
                .create();
        dialog.setOnShowListener(ignored ->
                dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
                    String text = input.getText().toString().trim();
                    if (text.isEmpty()) {
                        input.setError(getString(R.string.note_empty_error));
                        return;
                    }
                    if (editing) {
                        dbHelper.updateNote(note.id, text);
                    } else {
                        dbHelper.addNote(text);
                    }
                    reloadNotes();
                    dialog.dismiss();
                })
        );
        dialog.show();
    }

    private void showDeleteDialog(Note note) {
        new AlertDialog.Builder(this)
                .setTitle(R.string.delete_note)
                .setMessage(R.string.delete_confirmation)
                .setNegativeButton(R.string.cancel, null)
                .setPositiveButton(R.string.delete, (dialog, which) -> {
                    dbHelper.deleteNote(note.id);
                    reloadNotes();
                })
                .show();
    }

    private void reloadNotes() {
        notes.clear();
        notes.addAll(dbHelper.getAllNotes());
        adapter.clear();
        for (Note note : notes) {
            String date = dateFormat.format(new Date(note.updatedAt));
            adapter.add(note.text + "\n" + date);
        }
        adapter.notifyDataSetChanged();
    }

    @Override
    protected void onDestroy() {
        dbHelper.close();
        super.onDestroy();
    }
}
