# Backend

## Docker

Com `backend/.env` preenchido, execute dentro de `backend`:

```bash
docker compose up --build -d
docker compose ps
```

A API fica em `http://localhost:<PORT>`, usando a porta definida em `PORT` no `.env`.
`PORT` é obrigatório e deve ser um inteiro entre 1 e 65535; não há porta padrão.
O Compose sobe o PostgreSQL, espera o banco ficar saudável, aplica as migrações
e então inicia o backend. `GET /health` confirma que a API consegue consultar o
PostgreSQL. O banco usa um volume persistente; `docker compose down`
para os serviços sem apagar os dados.

O Compose lê `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `DATABASE_URL`
e `PORT` de `.env`. Na `DATABASE_URL` usada pelo Compose, o host deve
ser `db`, que é o nome do serviço PostgreSQL na rede interna. Mantenha nessa URL
as mesmas credenciais definidas nas variáveis `POSTGRES_*`.

Após alterações no código ou no schema, execute `docker compose up --build -d`
para reconstruir o cliente Prisma e a API, aplicar as migrações pelo serviço
`migrate` e recriar o container. `docker compose logs migrate api` mostra o resultado.
O hostname `db` só resolve dentro da rede Docker: com essa configuração, execute
migrações pelo Compose, e não com `pnpm db:deploy` no host.

## PostgreSQL

1. Crie um banco PostgreSQL e copie `.env.example` para `.env`.
2. Para executar fora do Docker, ajuste o host de `DATABASE_URL` para `localhost`.
3. Execute `pnpm install`, `pnpm db:deploy` e `pnpm dev` dentro de `backend`.

`pnpm db:deploy` aplica a migração versionada. Durante mudanças no schema, use
`pnpm db:migrate` para criar uma nova migração. `pnpm check` gera o cliente Prisma,
verifica TypeScript e valida o schema.

## API

### Swagger

Com a API iniciada, abra `http://localhost:<PORT>/docs`, usando o mesmo `PORT` do `.env`.
A interface Swagger UI permite filtrar os recursos e executar chamadas em **Try it out**.
A especificação OpenAPI está em `/openapi.json`; interface e assets são servidos
pelo backend, sem CDN.

Os exemplos são fictícios, válidos para os controllers e não populam o banco.
Crie primeiro um vendedor e um comprador, depois o produto com o `sellerId` retornado.
Use esses IDs nos pedidos. Vendedores são criados sem produtos; `product_ids` não é aceito no cadastro. Produtos de outro vendedor não podem ser reassociados. A busca `/ai` requer `GEMINI_API_KEY` válida.

`sellerId` é um UUID obrigatório na criação de produtos e nas respostas.
O `sellerId` é imutável e não é aceito no `PATCH`.
Crie o vendedor antes do produto. O schema exige uma referência a um vendedor existente.
A migração `20261128130000_product_seller_id` adiciona a coluna e
`20261128140000_require_product_seller` a torna obrigatória, com índice e chave
estrangeira. Produtos existentes precisam ter um vendedor válido antes da segunda migração.
Produtos são criados como rascunho (`isPublished: false`), mesmo se o corpo de
criação informar `isPublished: true`. `brand` e `imageURLs` são opcionais e
persistidos, com padrões `""` e `[]`. O campo opcional `stockQuantity` informa
a quantidade disponível: inteiro entre 0 e 2147483647, com padrão 0. Ele pode ser
definido no `POST`, atualizado no `PATCH` e aparece nas respostas de produtos.
A migração de estoque mantém os produtos existentes com quantidade 0 e impede
valores negativos no banco. Aplique-a antes de iniciar esta versão.
O estoque é global por produto, inclusive quando associado a vários vendedores.
A criação de pedidos exige produtos publicados com estoque disponível.

`PATCH /products/:id` permite alterar esses campos e o estado de publicação; `PATCH /products/:id/publish` e
`PATCH /products/:id/unpublish` também persistem esse estado. Busca e IA retornam
somente produtos publicados. Listagem e consulta por ID continuam mostrando
rascunhos para administração.

A nova migração preserva os registros existentes como rascunhos, sem marca e sem
imagens. Execute `pnpm db:deploy` antes de iniciar esta versão e publique os
produtos que devem aparecer nas buscas. A tabela legada `AISeller` e suas relações
foram preservadas para não excluir dados; ela não possui mais rotas na API.
Erros internos e conflitos de banco usam o tratamento padrão do Express e retornam `500`.

### Recursos

Todos os recursos oferecem `POST /`, `GET /` e `GET /:id`.
Produtos, compradores e vendedores também oferecem `PATCH /:id` e `DELETE /:id`.
Pedidos não oferecem atualização nem exclusão. O `POST` responde `201` com `{ "id": "..." }`; o `DELETE`
responde `204` quando remove o registro. IDs inválidos retornam `400`, registros
ausentes retornam `404`. Conflitos de referências no banco atualmente retornam `500`.

| Recurso  | Caminho       | Campos de criação                                  |
| -------- | ------------- | -------------------------------------------------- |
| Product  | `/products`   | `name`, `description`, `category`, `price`, `sellerId`         |
| Buyer    | `/buyers`     | `name`, `email`, `password`                                  |
| Seller   | `/sellers`    | `name`, `email`, `password` |
| Order    | `/orders`     | `buyer_id`, `seller_id`, `product_ids`                           |

Pedidos recebem e retornam `buyer_id`, `seller_id` e `product_ids` (array não vazio de UUIDs).
A ordem e repetições dos IDs são preservadas. A criação de pedidos transfere saldo do comprador ao vendedor e reduz o estoque
em uma transação. O registro da compra não pode ser alterado ou excluído pela API.
A migração `20261128000000_order_seller_and_products` preserva cada produto dos pedidos
antigos e atribui o vendedor apenas quando existe exatamente um vendedor associado ao
produto em `SellerProducts` ou `AISeller`. Se faltar vendedor ou houver ambiguidade,
a migração é interrompida sem alterar dados: resolva as associações legadas antes de
reaplicar. Aplique a migração antes de iniciar esta versão.

`PATCH` aceita um subconjunto não vazio dos campos editáveis.
Produtos não aceitam alteração de `sellerId`; vendedores não aceitam `product_ids`.
Para alterar a senha do vendedor, envie `password` e `oldPassword`; a senha atual é
verificada pelo domínio antes de persistir qualquer campo da atualização.
Para compradores, o `POST` exige `name`, `email` e `password`; o `PATCH` aceita
apenas `name` e `email`. O saldo não pode ser alterado pelo cadastro. As respostas de compradores preservam `id`, `name` e `balance`,
sem retornar credenciais. Para `Seller`,
`email` deve ser válido e único, e `password` deve ter pelo menos 8 caracteres.
A senha é armazenada com Argon2id; respostas de `GET`, `PATCH` e listagem nunca
incluem a senha ou seu hash. O schema atual exige email único e hash de senha em compradores e vendedores.
Compradores e vendedores novos começam com saldo zero; o domínio restaura
os saldos persistidos sem criar novas credenciais. O preço e
o saldo são centavos inteiros, armazenados como `Int`: `1000` representa 10,00.
O preço deve ser positivo e o saldo não negativo; o limite de ambos é 2147483647
centavos (limite do INTEGER do PostgreSQL). Produtos são associados ao vendedor
somente na criação pelo `sellerId`; `Order` e `AISeller` referenciam registros
existentes. Produtos, compradores e vendedores usados em pedidos, ou vendedores e produtos
usados em `AISeller`, não podem ser excluídos até que as referências sejam
removidas.

As rotas de vendedores ainda não têm autenticação ou autorização; as credenciais
persistidas não concedem acesso nem protegem alterações de cadastro nesta versão.

`GET /products/search` aceita `name`, `category`, `sortBy` (`name` ou `price`),
`sortOrder` (`asc` ou `desc`) e `limit` (1 a 100). A ordenação padrão é por nome
crescente. Sem `limit`, retorna todos os produtos encontrados. A busca ignora
acentos e diferenças entre maiúsculas e minúsculas. Por exemplo:

```text
GET /products/search?name=oculos&sortBy=price&sortOrder=asc
```

`POST /ai` recebe `{ "input": "..." }`. A IA extrai os filtros e a ordenação
para a busca; a resposta é um array de objetos com `name` e `price` formatado
(por exemplo, `{ "name": "Mouse", "price": "$ 0.30" }`). Retorna todos os produtos
encontrados, salvo quando o pedido especifica um limite; sem resultados, retorna `[]`.

Os presenters em `src/infra/http/presenters` definem os campos das respostas de cada
controller. Validação de entrada e status HTTP permanecem nos controllers.

O cliente Prisma é gerado em `src/generated/prisma` e não é versionado.
A imagem de produção compila o TypeScript para `dist` durante o build e executa
somente o JavaScript compilado no runtime.

Saldo insuficiente retorna HTTP `409` com `code: "INSUFFICIENT_BALANCE_ERROR"`.
A migração `20261128150000_money_integer_cents` converte as colunas monetárias
para INTEGER e preserva os valores inteiros existentes como centavos. Ela rejeita
frações e valores fora da faixa; não tenta adivinhar a unidade de dados antigos.
Se houver valores legados em unidade monetária, converta-os explicitamente para
centavos antes de aplicar essa migração. Ela não é aplicada pela geração do cliente.

## Prisma e imports

Os imports internos usam `@/` para `src/`. TypeScript, tsx e Vitest resolvem o
alias; o build usa `tsc-alias` para converter os imports emitidos para caminhos relativos em `dist`,
permitindo executar `node dist/server.js` sem um carregador adicional.
Os mappers em `src/infra/prisma/mappers` convertem os quatro recursos entre
Prisma e domínio, incluindo valores em centavos inteiros, credenciais e relações ordenadas.

Dentro de `backend`, regenere apenas o cliente com:

```bash
pnpm db:generate
```

A geração do cliente não altera o banco. Para um banco local descartável,
`pnpm exec prisma migrate reset --force` **apaga os dados** e aplica todas as
migrações; use somente com uma `DATABASE_URL` local apropriada. Para o banco
no Compose, execute `docker compose run --rm --build migrate pnpm exec prisma migrate reset --force`
com o serviço `db` iniciado. Depois, regenere o cliente no host.

A migração `20261128120000_align_user_domain` adiciona as credenciais de Buyer,
o saldo de Seller e torna obrigatórias as credenciais de ambos. Caso seja usada
em um banco com dados, ela interrompe sem apagar registros se faltarem credenciais.
Nesse cenário, antes de aplicá-la, crie as colunas opcionais `Buyer.email` e
`Buyer.password_hash` e preencha emails únicos e hashes Argon2id reais em ambos
os modelos. Não use emails fictícios nem senhas compartilhadas para migrar contas.

## Testes

`pnpm test`, `pnpm check` e `pnpm build` executam os gates locais.
Os testes PostgreSQL são opcionais na suíte padrão. Para executá-los, forneça
`TEST_DATABASE_URL` apontando para um banco de teste e rode `pnpm test:integration`.
A conta precisa poder criar schemas. Os testes criam um schema temporário exclusivo,
aplicam as migrações com registros legados e exercitam a API real. Ao final, removem
apenas esse schema. Nenhuma chamada ao Gemini é feita.
