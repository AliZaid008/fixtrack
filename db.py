"""
Small helper around PyMySQL so app.py stays readable.
Every function opens a connection, runs the SQL and closes it again.
"""

import datetime
import decimal

import pymysql

import config


def connect():
    return pymysql.connect(
        host=config.HOST,
        port=config.PORT,
        user=config.USER,
        password=config.PASSWORD,
        database=config.DATABASE,
        cursorclass=pymysql.cursors.DictCursor,
        autocommit=True,
    )


def clean(value):
    # MySQL gives back Decimal and datetime objects, the browser needs plain numbers and text
    if isinstance(value, decimal.Decimal):
        return float(value)
    if isinstance(value, (datetime.datetime, datetime.date)):
        return value.isoformat(sep=" ") if isinstance(value, datetime.datetime) else value.isoformat()
    return value


def clean_rows(rows):
    return [{k: clean(v) for k, v in row.items()} for row in rows]


def query(sql, params=()):
    """SELECT that returns a list of rows."""
    conn = connect()
    try:
        with conn.cursor() as cur:
            cur.execute(sql, params)
            return clean_rows(cur.fetchall())
    finally:
        conn.close()


def query_one(sql, params=()):
    rows = query(sql, params)
    return rows[0] if rows else None


def execute(sql, params=()):
    """INSERT / UPDATE. Returns the new id for inserts."""
    conn = connect()
    try:
        with conn.cursor() as cur:
            cur.execute(sql, params)
            return cur.lastrowid
    finally:
        conn.close()


def call(procedure, args=()):
    """CALL a stored procedure and return the rows it selects (if any)."""
    conn = connect()
    try:
        with conn.cursor() as cur:
            cur.callproc(procedure, args)
            return clean_rows(cur.fetchall())
    finally:
        conn.close()
