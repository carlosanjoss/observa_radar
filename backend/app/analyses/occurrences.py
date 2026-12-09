from datetime import datetime
from sqlalchemy import delete, insert
from app.models.entities import ConcordanceOccurrence
from .concordance import concordance


def index_concordance(db, run, batches, progress):
    table = ConcordanceOccurrence.__table__
    db.execute(delete(table).where(table.c.analysis_id == run.id))
    pending = []

    def flush():
        if pending:
            db.execute(insert(table), pending)
            pending.clear()

    def save(position, item):
        try:
            date = datetime.fromisoformat(item['created_at']) if item['created_at'] else None
        except ValueError:
            date = None
        pending.append({'analysis_id': run.id, 'position': position, 'platform': item['platform'],
                        'occurred_at': date, 'left_neighbor': item['left_neighbor'],
                        'right_neighbor': item['right_neighbor'], 'example': item})
        if len(pending) >= 500:
            flush()

    rows = (row for batch in batches for row in batch)
    result = concordance(rows, run.parameters, save, progress)
    flush()
    return result
