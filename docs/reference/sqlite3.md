# sqlite3 reference

- **What it is:** Python's built-in module for SQLite, a database that lives in a single file.
- **Why we use it:** `store.py` and `history.py` keep the cards, the exercise answers and the spoken tries in `my_data/words.db`.
- **Version checked:** the module shipped with Python 3.13 (standard library, nothing to install)
- **Install:** none
- **Official docs:** https://docs.python.org/3/library/sqlite3.html

## What we use

| Function / class | What it does | Used in |
|---|---|---|
| `sqlite3.connect(path) -> db` | Opens the database file, creating it if needed. `":memory:"` gives a throwaway database for tests. | `store` |
| `db.row_factory = sqlite3.Row` | Makes rows readable by column name; `dict(row)` turns one into a dict. | `store` |
| `db.executescript(sql)` | Runs several statements at once. We use it to create the tables. | `store` |
| `db.execute(sql, values) -> cursor` | Runs one statement. Each `?` in the SQL is filled from `values`. | `store`, `history` |
| `cursor.fetchone()`, iterating a cursor | Reads one row, or all rows. | `store`, `history` |
| `cursor.lastrowid` | The id of the row just inserted. | `store` |
| `with db:` | Saves the changes when the block ends, or undoes them if it raised. | `store`, `history` |
| `sqlite3.IntegrityError` | Raised when a rule is broken, here saving the same word twice. | `tests` |

## Minimal example

```python
import sqlite3

db = sqlite3.connect("example.db")
db.row_factory = sqlite3.Row
db.execute("CREATE TABLE IF NOT EXISTS words (id INTEGER PRIMARY KEY, french TEXT)")
with db:
    db.execute("INSERT INTO words (french) VALUES (?)", ["le chat"])
print([dict(row) for row in db.execute("SELECT * FROM words")])
```

## Gotchas

- Always pass values through `?` placeholders. Never build SQL by gluing user text into the string.
- Changes are not saved until you commit; `with db:` does that for you.
- A connection belongs to the thread that opened it. The server therefore opens a fresh one for each request.
- SQLite stores lists as text. `store.py` converts `homophones` and `picture_options` to and from JSON.
- There are no migrations in this prototype: after adding a field to `CARD_FIELDS`, delete `my_data/words.db` or add the column by hand.
