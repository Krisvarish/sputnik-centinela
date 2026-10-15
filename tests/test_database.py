"""
Tests for SQLAlchemy 2.x schema, relationships, foreign keys, and constraints.
"""
import uuid
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.exc import IntegrityError

from centinela.database import Base
from centinela.models import (
    UserProfile,
    Organization,
    OrgMembership,
    CatalogSatellite,
    Spacecraft,
    DataImport,
    OrbitalRecord,
    ForecastRun,
    ForecastPoint,
    AnomalyEvent,
    MonitoringJob,
    FleetItem,
    AuditRecord,
    utcnow,
)


@pytest.fixture
def db():
    # Use in-memory SQLite with foreign keys enabled
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
    with engine.connect() as conn:
        conn.exec_driver_sql("PRAGMA foreign_keys = ON")
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine)
    session = Session()
    yield session
    session.close()


def test_user_and_organization_creation(db):
    user = UserProfile(email="operator@centinela.internal", display_name="Lead Operator")
    db.add(user)
    db.commit()

    org = Organization(name="Centinela Dynamics", slug="centinela-dynamics", created_by=user.id)
    db.add(org)
    db.commit()

    mem = OrgMembership(org_id=org.id, user_id=user.id, role="owner")
    db.add(mem)
    db.commit()

    assert org.creator.id == user.id
    assert len(org.memberships) == 1
    assert org.memberships[0].role == "owner"


def test_organization_unique_slug(db):
    org1 = Organization(name="Alpha Corp", slug="alpha-corp")
    db.add(org1)
    db.commit()

    org2 = Organization(name="Alpha Corp Clone", slug="alpha-corp")
    db.add(org2)
    with pytest.raises(IntegrityError):
        db.commit()
    db.rollback()


def test_spacecraft_unique_custom_id_per_org(db):
    org = Organization(name="SpaceX Org", slug="spacex-org")
    db.add(org)
    db.commit()

    sc1 = Spacecraft(org_id=org.id, name="Starlink 1", custom_id="SL-1", regime="LEO")
    db.add(sc1)
    db.commit()

    # Same custom_id in same org must fail
    sc2 = Spacecraft(org_id=org.id, name="Starlink 1 Duplicate", custom_id="SL-1", regime="LEO")
    db.add(sc2)
    with pytest.raises(IntegrityError):
        db.commit()
    db.rollback()

    # Same custom_id in DIFFERENT org must succeed
    org2 = Organization(name="Other Org", slug="other-org")
    db.add(org2)
    db.commit()

    sc3 = Spacecraft(org_id=org2.id, name="Starlink 1 in Org 2", custom_id="SL-1", regime="LEO")
    db.add(sc3)
    db.commit()
    assert sc3.id != sc1.id


def test_spacecraft_cascade_deletion(db):
    org = Organization(name="Aero Corp", slug="aero-corp")
    db.add(org)
    db.commit()

    sc = Spacecraft(org_id=org.id, name="Aero-1", custom_id="A-1", regime="LEO")
    db.add(sc)
    db.commit()

    rec = OrbitalRecord(
        spacecraft_id=sc.id,
        record_timestamp=utcnow(),
        a_km=7000.0,
        inc_deg=51.6,
        ecc=0.001,
        source_type="tle",
        provenance="test",
    )
    db.add(rec)
    db.commit()

    assert db.query(OrbitalRecord).filter(OrbitalRecord.spacecraft_id == sc.id).count() == 1

    # Deleting spacecraft cascades and removes associated orbital records
    db.delete(sc)
    db.commit()
    assert db.query(OrbitalRecord).filter(OrbitalRecord.spacecraft_id == sc.id).count() == 0
