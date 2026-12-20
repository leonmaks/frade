const systemId = 'atlas.systems.orders'
const catalogSystemId = 'atlas.systems.orders.catalog'
const deliverySystemId = 'atlas.systems.delivery'
const prefix = 'kadzo.v2023.'
const referenceTo = (collection) => ({ $ref: '#/$rels/' + prefix + collection + '.' + collection })

const collection = (section, name, title, rows, attributes = {}) => ({
  section,
  name,
  title,
  rows,
  schema: {
    title,
    objects: { [name]: { route: '/' } },
    schema: {
      patternProperties: {
        '.*': {
          type: 'object',
          required: ['title'],
          properties: {
            title: { type: 'string' },
            description: { type: 'string' },
            comments: { type: 'array', items: { type: 'string' } },
            system: referenceTo('systems'),
            ...attributes,
          },
        },
      },
    },
  },
})

const entries = (name, title, count, attributes = {}) =>
  Array.from({ length: count }, (_, index) => {
    const number = index + 1
    return [
      'example.' + name + '.' + number,
      {
        title: title + ' ' + number,
        description: 'Синтетическое описание ' + number,
        comments: ['Пример комментария'],
        ...attributes,
      },
    ]
  })

const groups = entries('groups', 'Команда', 4)
const systems = [
  [systemId, { title: 'Портал заказов', 'change-type': 'Модифицируется' }],
  [catalogSystemId, { title: 'Справочник заказов' }],
  [deliverySystemId, { title: 'Сервис доставки' }],
  ...entries('systems', 'Система', 14),
].map(([id, record]) => [
  id,
  {
    description: 'Синтетическая система',
    comments: ['Пример комментария'],
    rto: 12,
    high_availability: { capacity_management: 'Включено' },
    'target-status': 'Целевая',
    'change-type': 'Используется',
    location: 'Внутренняя',
    group: groups[0][0],
    ...record,
  },
])
const systemAttributes = {
  rto: { type: 'number', minimum: 0 },
  high_availability: {
    type: 'object',
    properties: { capacity_management: { enum: ['Включено', 'Частичное', 'Отключено'] } },
  },
  'target-status': { enum: ['Целевая', 'Не целевая'] },
  'change-type': { enum: ['Используется', 'Планируется', 'Модифицируется'] },
  location: { enum: ['Внутренняя', 'Внешняя'] },
  group: referenceTo('groups'),
  parent: referenceTo('systems'),
}

const flows = entries('integrations', 'Обмен', 21).map(([id, record], index) => [
  id,
  {
    ...record,
    source: systems[index % systems.length][0],
    consumer: index === 20 ? 'example.systems.missing' : systems[(index + 1) % systems.length][0],
    status: 'Используется',
    async: index % 2 === 0,
    'data-objects': ['example.data_objects.1'],
    technologies: ['example.technologies.1'],
    'technical-use': 'Синхронизация',
  },
])
const flowAttributes = {
  source: referenceTo('systems'),
  consumer: referenceTo('systems'),
  status: { enum: ['Используется', 'Планируется'] },
  async: { type: 'boolean' },
  'data-objects': { type: 'array', items: referenceTo('data_objects') },
  technologies: { type: 'array', items: referenceTo('technologies') },
  'technical-use': { type: 'string' },
}

const families = [
  ['business', 'goals', 'Цель', 7],
  ['business', 'tasks', 'Задача', 7],
  ['business', 'processes', 'Процесс', 6],
  ['business', 'products', 'Продукт', 6],
  ['business', 'clients', 'Клиент', 6],
  ['business', 'channels', 'Канал', 6],
  ['business', 'services', 'Услуга', 6],
  ['information', 'data_objects', 'Объект данных', 6],
  ['information', 'domains', 'Домен', 6],
  ['information', 'datasets', 'Набор данных', 6],
  ['technical', 'technologies', 'Технология', 6],
  ['technical', 'softwares', 'Программное обеспечение', 6],
  ['application', 'components', 'Компонент', 6],
  ['application', 'interfaces', 'Интерфейс', 6],
  ['application', 'endpoints', 'Конечная точка', 6],
]

export function kaFixtureInputs(yaml) {
  const collections = [
    collection('application', 'systems', 'Системы', systems, systemAttributes),
    collection('application', 'integrations', 'Интеграции', flows, flowAttributes),
    collection('application', 'groups', 'Команды', groups),
    collection(
      'technical',
      'tech_params',
      'Технические параметры',
      entries('tech_params', 'Параметр', 4, { system: systemId, available: false }),
      { available: { type: 'boolean' } },
    ),
    ...families.map(([section, name, title, count]) =>
      collection(section, name, title, entries(name, title, count, { system: systemId })),
    ),
  ]
  const files = new Map()
  const data = (path, value) => files.set('KA/' + path, yaml(value))
  const metadata = (path, value) => files.set('metadata/' + path, yaml(value))
  const schemaBase = 'kadzo/v2025/entities/'
  const pathFor = ({ section, name }) => section + '/' + name + '.yaml'
  data('root.yaml', { imports: ['v2023/catalog.yaml'], sber: { fixture: true } })
  data('v2023/catalog.yaml', {
    imports: [
      'application/index.yaml',
      ...collections.filter(({ section }) => section !== 'application').map(pathFor),
    ],
  })
  data('v2023/application/index.yaml', {
    imports: collections
      .filter(({ section }) => section === 'application')
      .map(({ name }) => name + '.yaml'),
  })
  metadata(schemaBase + 'root.yaml', {
    imports: collections.filter(({ name }) => name !== 'tech_params').map(pathFor),
  })
  for (const item of collections) {
    data('v2023/' + pathFor(item), { [prefix + item.name]: Object.fromEntries(item.rows) })
    const definition = { entities: { [prefix + item.name]: item.schema } }
    if (item.name === 'tech_params') {
      metadata('kadzo/v2023/entities/technical/tech_params.yaml', definition)
    } else {
      metadata(schemaBase + pathFor(item), definition)
    }
  }
  for (const [doc, title] of [
    ['kadzo-app', 'Прикладная архитектура'],
    ['kadzo-ba', 'Бизнес-архитектура'],
    ['kadzo-da', 'Архитектура данных'],
    ['kadzo-change', 'Управление изменениями'],
  ]) {
    files.set(
      'metadata/docs/metamodel/' + doc + '.md',
      '# ' + title + '\n\nДокументация синтетической метамодели Frade.\n',
    )
  }
  files.set(
    'metadata/docs/metamodel/kadzo-app.md',
    '# Прикладная архитектура\n\n## Системы (`kadzo.v2023.systems`)\n\n' +
      'Синтетические системы контрольного примера.\n\n' +
      '|`rto`|Время восстановления|Допустимое время восстановления в часах.|\n',
  )
  return {
    files,
    counts: Object.fromEntries(collections.map(({ name, rows }) => [prefix + name, rows.length])),
  }
}
