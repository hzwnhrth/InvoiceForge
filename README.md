# InvoiceForge

Invoice management system built with PHP and JavaScript.

![PHP](https://img.shields.io/badge/PHP-8.0+-777BB4?style=flat-square&logo=php&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-ES6+-F7DF1E?style=flat-square&logo=javascript&logoColor=black)

## Features

- Create, edit, and delete invoices
- Client management with auto-complete
- Line items with quantity, price, and tax calculation
- Invoice status workflow (draft, sent, paid, overdue)
- Invoice preview with print-ready layout
- Dashboard with invoice statistics
- Search and filter by status
- PHP REST API with JSON file storage

## Setup

```bash
git clone https://github.com/hzwnhrth/InvoiceForge.git
cd InvoiceForge
php -S localhost:8000
```

Open `http://localhost:8000` in your browser.

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/invoices.php?action=list` | List all invoices |
| GET | `/api/invoices.php?action=get&id={id}` | Get single invoice |
| POST | `/api/invoices.php?action=create` | Create invoice |
| PUT | `/api/invoices.php?action=update&id={id}` | Update invoice |
| DELETE | `/api/invoices.php?action=delete&id={id}` | Delete invoice |
| GET | `/api/invoices.php?action=stats` | Invoice statistics |

## License

MIT
