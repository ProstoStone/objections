# Каталог критики / Catalog of Criticism

**Single source / Единый источник:** edit the article content only in `corpus.html` (RU) and `en/corpus.html` (EN). Both complete source editions are intentionally excluded from search indexing; they are also the exact data loaded by the interactive notebook.

Редактировать тексты следует только в этих двух исходниках. Компактные `index.html`, отдельные `cr-NNN.html` и `sitemap.xml` создаются автоматически из исходников, а не редактируются отдельно. Старые адреса блокнота `#list/cr-NNN` сохраняются. Каждая статья также доступна по самостоятельному адресу без JavaScript.

After editing / После правки, run the generator in the **same commit**:

```sh
python3 scripts/build_catalogue.py
python3 scripts/build_catalogue.py --check
python3 -m unittest discover -s scripts -p 'test_*.py'
node --check catalog.js
node scripts/test_catalog_loader.cjs
```

CI validates deterministic generated output and source integrity on pushes and pull requests. No publication jobs or search services are contacted by this validation.
