"""Import only the columns mapped to fields understood by the analysis engine."""
import csv
import io
from datetime import datetime
from uuid import uuid4
from zoneinfo import ZoneInfo

from sqlalchemy import Column, DateTime, Integer, MetaData, Table, Text

from app.models.entities import DatasetPermission, DatasetRegistry

MAX_CSV_MIB = 512
MAX_CSV_BYTES = MAX_CSV_MIB * 1024 * 1024
MAX_RECORD_CHARS = 4 * 1024 * 1024
CSV_SCHEMA = "radar_app"
CSV_TIMEZONE = ZoneInfo("America/Sao_Paulo")
CSV_FIELDS = (
    "text", "created_at", "platform", "author", "collection",
    "layer1", "human_layer1", "model_version", "layer2", "layer3", "layer4", "source_id", "target_id",
)


def csv_reader(content, delimiter, encoding):
    if delimiter not in (",", ";", "\t"):
        raise ValueError("Selecione vírgula, ponto e vírgula ou tabulação como separador.")
    stream = io.TextIOWrapper(content, encoding=encoding, errors="replace", newline="")
    record_chars = 0

    def lines():
        nonlocal record_chars
        while line := stream.readline(MAX_RECORD_CHARS + 1):
            record_chars += len(line)
            if record_chars > MAX_RECORD_CHARS:
                raise ValueError("O arquivo contém um registro acima de 4 Mi caracteres.")
            yield line

    def records():
        nonlocal record_chars
        reader = csv.reader(lines(), delimiter=delimiter, strict=True)
        for row in reader:
            record_chars = 0
            yield reader.line_num, row

    reader = records()
    _, first = next(reader, (0, []))
    headers = [value.strip() for value in first]
    if not headers or any(not name for name in headers) or len(headers) != len(set(headers)):
        raise ValueError("Use uma primeira linha com nomes de colunas preenchidos e sem duplicatas.")
    if len(headers) > 200 or any(len(name) > 200 for name in headers):
        raise ValueError("Use até 200 colunas, com nomes de até 200 caracteres.")
    return headers, reader


def csv_rows(headers, reader):
    for line_num, row in reader:
        if not any(value.strip() for value in row):
            continue
        if len(row) != len(headers):
            raise ValueError(f"Linha {line_num}: confira o separador e o número de colunas.")
        yield line_num, row


def parse_date(value):
    try:
        parsed = datetime.fromisoformat(value)
    except ValueError:
        parsed = datetime.strptime(value, "%d/%m/%Y")
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=CSV_TIMEZONE)


def import_csv(db, user, filename, mapping, headers, reader):
    if not isinstance(mapping, dict) or not mapping or set(mapping) - set(CSV_FIELDS):
        raise ValueError("Selecione pelo menos uma coluna para usar na análise.")
    if any(type(index) is not int or not 0 <= index < len(headers) for index in mapping.values()):
        raise ValueError("O mapeamento contém colunas que não estão no arquivo.")
    if ("source_id" in mapping) != ("target_id" in mapping):
        raise ValueError("Para a rede de interação, selecione as colunas de origem e destino.")

    evaluation_fields = {"layer1", "human_layer1", "model_version"}
    if "human_layer1" in mapping and (not evaluation_fields <= mapping.keys()
                                     or len({mapping[key] for key in evaluation_fields}) != 3):
        raise ValueError("Para avaliar a classificação, mapeie colunas distintas para predição, rótulo humano e versão do modelo.")

    dataset_id = str(uuid4())
    table = Table(
        f"csv_{dataset_id.replace('-', '')}", MetaData(),
        Column("id", Integer, primary_key=True, autoincrement=False),
        *(Column(field, DateTime(timezone=True) if field == "created_at" else Text) for field in mapping),
        schema=CSV_SCHEMA,
    )
    connection = db.connection()
    table.create(connection)
    batch = []
    batch_chars = 0
    count = 0
    for count, (line_num, row) in enumerate(csv_rows(headers, reader), start=1):
        record = {field: row[index].strip() or None for field, index in mapping.items()}
        if record.get("created_at"):
            try:
                record["created_at"] = parse_date(record["created_at"])
            except ValueError:
                raise ValueError(
                    f"Linha {line_num}: data inválida. Use AAAA-MM-DD, DD/MM/AAAA ou data e hora ISO."
                ) from None
        batch.append({"id": count, **record})
        batch_chars += sum(len(row[index]) for index in mapping.values())
        if len(batch) == 1000 or batch_chars >= MAX_RECORD_CHARS:
            connection.execute(table.insert(), batch)
            batch.clear()
            batch_chars = 0
    if batch:
        connection.execute(table.insert(), batch)
    if not count:
        raise ValueError("O arquivo precisa ter pelo menos uma linha de dados.")

    dataset = DatasetRegistry(
        id=dataset_id,
        display_name=f"CSV · {filename}"[:200],
        source_schema=CSV_SCHEMA,
        source_table=table.name,
        adapter_config={
            "source_kind": "csv",
            "csv_columns": {field: headers[index] for field, index in mapping.items()},
            "fields": {field: field for field in ("id", *mapping)},
            "date_timezone": CSV_TIMEZONE.key,
        },
        is_active=True,
    )
    db.add_all([dataset, DatasetPermission(user_id=user.id, dataset_id=dataset_id)])
    return dataset, count
