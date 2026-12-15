from ipaddress import ip_address
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status

from .. import crud
from ..dependencies import SessionDep
from ..models import CityRead, OrderCreate, OrderDetailRead, OrderPage


def require_local_access(request: Request) -> None:
    if request.client is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Orders are available only from this computer.",
        )
    try:
        is_local = ip_address(request.client.host).is_loopback
    except ValueError:
        is_local = False
    if not is_local:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Orders are available only from this computer.",
        )


router = APIRouter(
    prefix="/orders",
    tags=["orders"],
    dependencies=[Depends(require_local_access)],
)


@router.get("/checkout/cities", response_model=list[CityRead])
def list_checkout_cities(session: SessionDep) -> list[CityRead]:
    return crud.list_checkout_cities(session)


@router.post(
    "",
    response_model=OrderDetailRead,
    status_code=status.HTTP_201_CREATED,
)
def create_order(payload: OrderCreate, session: SessionDep) -> OrderDetailRead:
    try:
        return crud.create_order(session, payload)
    except crud.InsufficientStockError as error:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(error),
        ) from error
    except crud.CheckoutValidationError as error:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(error),
        ) from error


@router.get("", response_model=OrderPage)
def list_orders(
    session: SessionDep,
    order_status: Annotated[str | None, Query(alias="status")] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> OrderPage:
    return crud.list_orders(
        session,
        status=order_status,
        limit=limit,
        offset=offset,
    )


@router.get("/{order_id}", response_model=OrderDetailRead)
def get_order(order_id: int, session: SessionDep) -> OrderDetailRead:
    order = crud.get_order_detail(session, order_id)
    if order is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Order not found.",
        )
    return order
