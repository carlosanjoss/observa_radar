"""Agreement against researcher-supplied paired human labels."""
from collections import Counter, defaultdict


def binary_label(value):
    if isinstance(value, bool):
        return value
    if not isinstance(value, str):
        return None
    normalized = value.strip().casefold().replace('_', ' ').replace('-', ' ')
    if normalized in {'hate', 'ódio', 'odio', 'true', '1'}:
        return True
    if normalized in {'non hate', 'not hate', 'não hate', 'nao hate', 'não ódio', 'nao odio', 'false', '0'}:
        return False
    return None


class BinaryEvaluation:
    def __init__(self):
        self.versions = defaultdict(Counter)
        self.documents = 0
        self.mapped = False

    def add(self, row):
        self.documents += 1
        if 'human_layer1' not in row:
            return
        self.mapped = True
        actual = binary_label(row.get('human_layer1'))
        predicted = binary_label(row.get('layer1'))
        version = str(row.get('model_version') or '').strip()
        if version and actual is not None and predicted is not None:
            self.versions[version]['paired'] += 1
            self.versions[version]['errors'] += actual != predicted

    def result(self):
        if not self.mapped:
            return None
        return {
            'method': 'discordância binária com os rótulos humanos informados na fonte',
            'documents': self.documents,
            'excluded': self.documents - sum(row['paired'] for row in self.versions.values()),
            'versions': [
                {'model_version': version, **counts, 'error_rate': counts['errors'] / counts['paired']}
                for version, counts in sorted(self.versions.items())
            ],
        }
